use serde::Serialize;
use std::collections::VecDeque;
#[cfg(windows)]
use std::ffi::OsString;
use std::io::{self, BufRead, BufReader, Read, Write};
use std::net::{SocketAddr, TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};

#[cfg(windows)]
use std::os::windows::io::AsRawHandle;
#[cfg(windows)]
use std::os::windows::process::CommandExt;

#[cfg(unix)]
use std::os::unix::process::CommandExt;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

const DEFAULT_PORT: u16 = 8765;
const HEALTH_POLL_INTERVAL: Duration = Duration::from_millis(200);
const STARTUP_TIMEOUT: Duration = Duration::from_secs(30);
const MAX_LOG_LINES: usize = 40;

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BackendInfo {
    pub base_url: String,
    pub port: u16,
    pub ready: bool,
    pub error: Option<String>,
}

impl BackendInfo {
    fn starting(port: u16) -> Self {
        Self {
            base_url: format!("http://127.0.0.1:{port}"),
            port,
            ready: false,
            error: None,
        }
    }

    fn failed(port: u16, message: impl Into<String>) -> Self {
        Self {
            base_url: if port > 0 {
                format!("http://127.0.0.1:{port}")
            } else {
                String::new()
            },
            port,
            ready: false,
            error: Some(message.into()),
        }
    }
}

#[derive(Debug, Clone)]
struct RuntimePaths {
    resource_base: PathBuf,
    python_exe: PathBuf,
    backend_dir: PathBuf,
    ffmpeg_bin_dir: PathBuf,
    #[cfg(target_os = "linux")]
    lib_dir: PathBuf,
}

// Windows Job Object wrapper enforcing OS-level teardown of the Python sidecar tree.
//
// Why this exists alongside explicit `ProcessGuard::terminate`: if the Tauri desktop app
// crashes or is force-killed via Task Manager, neither `Drop` nor `RunEvent::Exit` runs.
// Assigning the sidecar to a Job Object with `JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE` lets the
// Windows kernel automatically terminate the Python backend and any Manim/FFmpeg/pdflatex
// descendants the instant our process handle table is closed.
#[cfg(windows)]
struct WinJobHandle {
    raw: windows_sys::Win32::Foundation::HANDLE,
}

// Win32 HANDLE is safe to send/share across threads when guarded by a Mutex.
#[cfg(windows)]
unsafe impl Send for WinJobHandle {}
#[cfg(windows)]
unsafe impl Sync for WinJobHandle {}

#[cfg(windows)]
impl WinJobHandle {
    fn create_kill_on_close() -> Result<Self, String> {
        use windows_sys::Win32::Foundation::{CloseHandle, FALSE};
        use windows_sys::Win32::System::JobObjects::{
            CreateJobObjectW, JobObjectExtendedLimitInformation, SetInformationJobObject,
            JOBOBJECT_EXTENDED_LIMIT_INFORMATION, JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE,
        };

        unsafe {
            let handle = CreateJobObjectW(std::ptr::null(), std::ptr::null());
            if handle.is_null() {
                return Err(format!(
                    "CreateJobObjectW failed: {}",
                    io::Error::last_os_error()
                ));
            }

            let mut info: JOBOBJECT_EXTENDED_LIMIT_INFORMATION = std::mem::zeroed();
            info.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;

            let ok = SetInformationJobObject(
                handle,
                JobObjectExtendedLimitInformation,
                &info as *const _ as *const _,
                std::mem::size_of::<JOBOBJECT_EXTENDED_LIMIT_INFORMATION>() as u32,
            );
            if ok == FALSE {
                let err = io::Error::last_os_error();
                CloseHandle(handle);
                return Err(format!("SetInformationJobObject failed: {err}"));
            }

            Ok(Self { raw: handle })
        }
    }

    fn assign_child(&self, child: &Child) -> Result<(), String> {
        use windows_sys::Win32::Foundation::{FALSE, HANDLE};
        use windows_sys::Win32::System::JobObjects::AssignProcessToJobObject;

        let proc_handle = child.as_raw_handle() as HANDLE;
        unsafe {
            let ok = AssignProcessToJobObject(self.raw, proc_handle);
            if ok == FALSE {
                return Err(format!(
                    "AssignProcessToJobObject failed: {}",
                    io::Error::last_os_error()
                ));
            }
        }
        Ok(())
    }
}

#[cfg(windows)]
impl Drop for WinJobHandle {
    fn drop(&mut self) {
        if !self.raw.is_null() {
            unsafe {
                windows_sys::Win32::Foundation::CloseHandle(self.raw);
            }
            self.raw = std::ptr::null_mut();
        }
    }
}

// Owns the active sidecar child handle and guarantees process-tree cleanup on shutdown,
// restart, or abnormal unwind via Drop.
struct ProcessGuard {
    child: Option<Child>,
    #[cfg(windows)]
    job: Option<WinJobHandle>,
}

impl ProcessGuard {
    fn terminate(&mut self) {
        if let Some(mut child) = self.child.take() {
            let pid = child.id();

            #[cfg(windows)]
            {
                // Run `taskkill /F /T` first so Manim/FFmpeg/pdflatex child processes exit
                // immediately and release workdir file handles before we reap the parent.
                let _ = Command::new("taskkill")
                    .args(["/F", "/T", "/PID", &pid.to_string()])
                    .stdin(Stdio::null())
                    .stdout(Stdio::null())
                    .stderr(Stdio::null())
                    .creation_flags(CREATE_NO_WINDOW)
                    .status();
                let _ = child.kill();
                let _ = child.wait();
            }

            #[cfg(unix)]
            {
                // Signal the negative PGID (created via `setpgid(0, 0)` in `pre_exec`) so
                // every descendant in the sidecar's process group receives SIGTERM, then
                // escalate to SIGKILL after 1.5s to prevent orphaned render workers.
                let pgid = -(pid as libc::pid_t);
                unsafe {
                    libc::kill(pgid, libc::SIGTERM);
                }
                let deadline = Instant::now() + Duration::from_millis(1500);
                let mut exited = false;
                while Instant::now() < deadline {
                    if let Ok(Some(_)) = child.try_wait() {
                        exited = true;
                        break;
                    }
                    thread::sleep(Duration::from_millis(50));
                }
                if !exited {
                    unsafe {
                        libc::kill(pgid, libc::SIGKILL);
                    }
                    let _ = child.kill();
                    let _ = child.wait();
                }
            }
        }

        // Dropping the Job Object closes its handle and enforces JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
        #[cfg(windows)]
        {
            self.job.take();
        }
    }
}

impl Drop for ProcessGuard {
    fn drop(&mut self) {
        self.terminate();
    }
}

pub struct BackendState {
    info: Mutex<BackendInfo>,
    process: Mutex<ProcessGuard>,
    resource_dir: Mutex<Option<PathBuf>>,
    logs: Arc<Mutex<VecDeque<String>>>,
}

impl BackendState {
    pub fn new() -> Arc<Self> {
        Arc::new(Self {
            info: Mutex::new(BackendInfo {
                base_url: String::new(),
                port: 0,
                ready: false,
                error: None,
            }),
            process: Mutex::new(ProcessGuard {
                child: None,
                #[cfg(windows)]
                job: None,
            }),
            resource_dir: Mutex::new(None),
            logs: Arc::new(Mutex::new(VecDeque::with_capacity(MAX_LOG_LINES))),
        })
    }

    pub fn info(&self) -> BackendInfo {
        self.info.lock().unwrap().clone()
    }

    pub fn start(self: &Arc<Self>, resource_dir: Option<PathBuf>) {
        if let Some(dir) = resource_dir {
            *self.resource_dir.lock().unwrap() = Some(dir);
        }
        self.spawn_and_probe();
    }

    pub fn restart(self: &Arc<Self>) -> BackendInfo {
        self.shutdown();
        self.spawn_and_probe();
        self.info()
    }

    pub fn shutdown(&self) {
        if let Ok(mut guard) = self.process.lock() {
            guard.terminate();
        }
    }

    fn spawn_and_probe(self: &Arc<Self>) {
        // Ensure any previous instance is cleaned up before starting a new one
        self.shutdown();
        if let Ok(mut logs) = self.logs.lock() {
            logs.clear();
        }

        let port = match pick_port() {
            Ok(p) => p,
            Err(err) => {
                *self.info.lock().unwrap() =
                    BackendInfo::failed(0, format!("Failed to allocate localhost port: {err}"));
                return;
            }
        };

        *self.info.lock().unwrap() = BackendInfo::starting(port);

        let configured_resource_dir = self.resource_dir.lock().unwrap().clone();
        let runtime = match locate_runtime(configured_resource_dir.as_deref()) {
            Ok(paths) => paths,
            Err(err) => {
                *self.info.lock().unwrap() = BackendInfo::failed(port, err);
                return;
            }
        };

        let mut cmd = Command::new(&runtime.python_exe);
        cmd.args([
            "-m",
            "app.cli",
            "--host",
            "127.0.0.1",
            "--port",
            &port.to_string(),
            "--no-browser",
        ])
        .current_dir(&runtime.backend_dir)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .env_remove("PYTHONHOME")
        .env_remove("VIRTUAL_ENV")
        // Export MANIM_STAGE_PORT so the Python backend's dynamic CORS / Origin allowlist
        // trusts this exact loopback port even when pick_port() falls back from 8765.
        .env("MANIM_STAGE_PORT", port.to_string())
        .env("MANIM_STAGE_RESOURCE_DIR", &runtime.resource_base)
        .env("MANIM_STAGE_FFMPEG_DIR", &runtime.ffmpeg_bin_dir)
        .env("PYTHONPATH", &runtime.backend_dir)
        .env("PYTHONNOUSERSITE", "1")
        .env("PYTHONUTF8", "1")
        .env("PYTHONIOENCODING", "utf-8");

        // Prepend bundled ffmpeg and python directories to PATH for DLL/binary discovery
        let mut path_entries: Vec<PathBuf> = Vec::new();
        if runtime.ffmpeg_bin_dir.is_dir() {
            path_entries.push(runtime.ffmpeg_bin_dir.clone());
        }
        if let Some(py_parent) = runtime.python_exe.parent() {
            path_entries.push(py_parent.to_path_buf());
            let scripts_dir = py_parent.join("Scripts");
            if scripts_dir.is_dir() {
                path_entries.push(scripts_dir);
            }
        }
        if let Some(existing_path) = std::env::var_os("PATH") {
            path_entries.extend(std::env::split_paths(&existing_path));
        }
        if let Ok(joined) = std::env::join_paths(path_entries) {
            cmd.env("PATH", joined);
        }

        // On Linux, prepend bundled native shared libraries (<runtime>/lib, e.g. libcairo/libpango)
        // to LD_LIBRARY_PATH so compiled extensions resolve relocatably without host dev packages.
        #[cfg(target_os = "linux")]
        {
            if runtime.lib_dir.is_dir() {
                let mut lib_entries: Vec<PathBuf> = vec![runtime.lib_dir.clone()];
                if let Some(existing_ld) = std::env::var_os("LD_LIBRARY_PATH") {
                    lib_entries.extend(
                        std::env::split_paths(&existing_ld).filter(|p| !p.as_os_str().is_empty()),
                    );
                }
                if let Ok(joined) = std::env::join_paths(lib_entries) {
                    cmd.env("LD_LIBRARY_PATH", joined);
                }
            }
        }

        #[cfg(windows)]
        {
            cmd.creation_flags(CREATE_NO_WINDOW);
        }

        #[cfg(unix)]
        {
            unsafe {
                cmd.pre_exec(|| {
                    // Place backend in its own process group so shutdown cleans up all child processes
                    if libc::setpgid(0, 0) != 0 {
                        return Err(io::Error::last_os_error());
                    }
                    Ok(())
                });
            }
        }

        let mut child = match cmd.spawn() {
            Ok(c) => c,
            Err(err) => {
                *self.info.lock().unwrap() = BackendInfo::failed(
                    port,
                    format!(
                        "Failed to start bundled Python backend ({}): {err}",
                        runtime.python_exe.display()
                    ),
                );
                return;
            }
        };

        // Drain stdout/stderr in background threads so pipe buffers never stall the backend
        if let Some(stdout) = child.stdout.take() {
            spawn_log_drainer(stdout, Arc::clone(&self.logs));
        }
        if let Some(stderr) = child.stderr.take() {
            spawn_log_drainer(stderr, Arc::clone(&self.logs));
        }

        #[cfg(windows)]
        let job = match WinJobHandle::create_kill_on_close() {
            Ok(job_handle) => {
                if let Err(err) = job_handle.assign_child(&child) {
                    eprintln!("[ManimStage] Warning: {err}");
                }
                Some(job_handle)
            }
            Err(err) => {
                eprintln!("[ManimStage] Warning: {err}");
                None
            }
        };

        {
            let mut guard = self.process.lock().unwrap();
            guard.child = Some(child);
            #[cfg(windows)]
            {
                guard.job = job;
            }
        }

        // Background health readiness probe
        let state_ref = Arc::clone(self);
        thread::spawn(move || {
            let deadline = Instant::now() + STARTUP_TIMEOUT;

            while Instant::now() < deadline {
                if probe_health(port) {
                    let mut info = state_ref.info.lock().unwrap();
                    if info.port == port {
                        info.ready = true;
                        info.error = None;
                    }
                    return;
                }

                // Check if backend process exited prematurely
                let exited_status = {
                    let mut guard = state_ref.process.lock().unwrap();
                    if let Some(child) = guard.child.as_mut() {
                        child.try_wait().ok().flatten()
                    } else {
                        // Process was shut down externally
                        return;
                    }
                };

                if let Some(status) = exited_status {
                    // Brief pause to let drainer capture final stderr lines
                    thread::sleep(Duration::from_millis(120));
                    let tail = state_ref.log_tail();
                    let msg = if tail.is_empty() {
                        format!("Local backend exited unexpectedly ({status}).")
                    } else {
                        format!("Local backend exited unexpectedly ({status}):\n{tail}")
                    };
                    let mut info = state_ref.info.lock().unwrap();
                    if info.port == port {
                        info.ready = false;
                        info.error = Some(msg);
                    }
                    return;
                }

                thread::sleep(HEALTH_POLL_INTERVAL);
            }

            let tail = state_ref.log_tail();
            let msg = if tail.is_empty() {
                format!(
                    "Timed out after {}s waiting for local backend on port {port}.",
                    STARTUP_TIMEOUT.as_secs()
                )
            } else {
                format!(
                    "Timed out after {}s waiting for local backend on port {port}:\n{tail}",
                    STARTUP_TIMEOUT.as_secs()
                )
            };
            let mut info = state_ref.info.lock().unwrap();
            if info.port == port && !info.ready {
                info.error = Some(msg);
            }
        });
    }

    fn log_tail(&self) -> String {
        let logs = self.logs.lock().unwrap();
        let start = logs.len().saturating_sub(8);
        logs.iter().skip(start).cloned().collect::<Vec<_>>().join("\n")
    }
}

fn spawn_log_drainer<R: Read + Send + 'static>(reader: R, logs: Arc<Mutex<VecDeque<String>>>) {
    thread::spawn(move || {
        let buf = BufReader::new(reader);
        for line in buf.lines().map_while(Result::ok) {
            let trimmed = line.trim();
            if trimmed.is_empty() {
                continue;
            }
            if let Ok(mut q) = logs.lock() {
                if q.len() >= MAX_LOG_LINES {
                    q.pop_front();
                }
                q.push_back(trimmed.to_string());
            }
        }
    });
}

// Prefer DEFAULT_PORT (8765) for predictable local diagnostics, but fall back to an
// OS-assigned ephemeral loopback port (port 0) if 8765 is already occupied (e.g. by a
// running `start.bat` or `manim-stage` CLI session) so the desktop app never fails to boot.
fn pick_port() -> io::Result<u16> {
    if let Ok(listener) = TcpListener::bind(("127.0.0.1", DEFAULT_PORT)) {
        drop(listener);
        return Ok(DEFAULT_PORT);
    }
    let listener = TcpListener::bind(("127.0.0.1", 0))?;
    let port = listener.local_addr()?.port();
    drop(listener);
    Ok(port)
}

fn probe_health(port: u16) -> bool {
    let addr = SocketAddr::from(([127, 0, 0, 1], port));
    let Ok(mut stream) = TcpStream::connect_timeout(&addr, Duration::from_millis(400)) else {
        return false;
    };
    let _ = stream.set_read_timeout(Some(Duration::from_millis(600)));
    let _ = stream.set_write_timeout(Some(Duration::from_millis(400)));

    let request = format!(
        "GET /api/health HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nConnection: close\r\n\r\n"
    );
    if stream.write_all(request.as_bytes()).is_err() {
        return false;
    }

    let mut buf = [0u8; 512];
    let Ok(n) = stream.read(&mut buf) else {
        return false;
    };
    if n == 0 {
        return false;
    }
    let head = String::from_utf8_lossy(&buf[..n]);
    head.lines()
        .next()
        .map(|line| line.contains(" 200 "))
        .unwrap_or(false)
}

fn candidate_python(runtime_root: &Path) -> Option<PathBuf> {
    #[cfg(windows)]
    let candidates = [
        runtime_root.join("python").join("python.exe"),
        runtime_root.join("python").join("Scripts").join("python.exe"),
    ];

    #[cfg(not(windows))]
    let candidates = [
        runtime_root.join("python").join("bin").join("python3"),
        runtime_root.join("python").join("bin").join("python"),
    ];

    candidates.into_iter().find(|p| p.is_file())
}

fn try_runtime_root(runtime_root: &Path) -> Option<RuntimePaths> {
    let python_exe = candidate_python(runtime_root)?;
    let backend_dir = runtime_root.join("backend");
    if !backend_dir.join("app").is_dir() {
        return None;
    }
    let ffmpeg_bin_dir = runtime_root.join("ffmpeg").join("bin");
    #[cfg(target_os = "linux")]
    let lib_dir = runtime_root.join("lib");
    let resource_base = runtime_root
        .parent()
        .map(Path::to_path_buf)
        .unwrap_or_else(|| runtime_root.to_path_buf());

    Some(RuntimePaths {
        resource_base,
        python_exe,
        backend_dir,
        ffmpeg_bin_dir,
        #[cfg(target_os = "linux")]
        lib_dir,
    })
}

fn locate_runtime(resource_dir: Option<&Path>) -> Result<RuntimePaths, String> {
    let mut searched: Vec<PathBuf> = Vec::new();

    if let Some(env_dir) = std::env::var_os("MANIM_STAGE_RUNTIME_DIR") {
        let p = PathBuf::from(env_dir);
        searched.push(p.clone());
        if let Some(found) = try_runtime_root(&p) {
            return Ok(found);
        }
    }

    if let Some(res_dir) = resource_dir {
        // Strip Windows UNC verbatim prefix (\\?\) if present so Python & Manim see normal paths
        let normalized = strip_verbatim_prefix(res_dir);
        for candidate in [
            normalized.join("runtime"),
            normalized.join("resources").join("runtime"),
        ] {
            searched.push(candidate.clone());
            if let Some(found) = try_runtime_root(&candidate) {
                return Ok(found);
            }
        }
    }

    if let Ok(exe_path) = std::env::current_exe() {
        if let Some(exe_dir) = exe_path.parent() {
            let normalized = strip_verbatim_prefix(exe_dir);
            for candidate in [
                normalized.join("runtime"),
                normalized.join("resources").join("runtime"),
            ] {
                searched.push(candidate.clone());
                if let Some(found) = try_runtime_root(&candidate) {
                    return Ok(found);
                }
            }
        }
    }

    #[cfg(debug_assertions)]
    {
        // Development fallback: desktop/src-tauri/resources/runtime
        let manifest_runtime = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("resources")
            .join("runtime");
        searched.push(manifest_runtime.clone());
        if let Some(found) = try_runtime_root(&manifest_runtime) {
            return Ok(found);
        }
    }

    let searched_list = searched
        .iter()
        .map(|p| format!("  - {}", p.display()))
        .collect::<Vec<_>>()
        .join("\n");
    Err(format!(
        "Bundled Python runtime not found. Checked:\n{searched_list}"
    ))
}

fn strip_verbatim_prefix(path: &Path) -> PathBuf {
    #[cfg(windows)]
    {
        let raw: OsString = path.as_os_str().to_os_string();
        if let Some(s) = raw.to_str() {
            if let Some(stripped) = s.strip_prefix(r"\\?\") {
                return PathBuf::from(stripped);
            }
        }
    }
    path.to_path_buf()
}
