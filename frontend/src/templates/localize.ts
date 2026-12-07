import type { Language, SceneDocument, TemplateDescriptor } from "../core/ir/types";

interface EnglishTemplateOverlay {
  title: string;
  description: string;
  category: string;
  tags: string[];
  metaTitle: string;
  metaDescription: string;
  objectNames: Record<string, string>;
  textContents: Record<string, string>;
  braceLabels?: Record<string, string>;
  stepLabels: Record<string, string>;
}

/**
 * Pure-ASCII English overlays for all 8 built-in templates so English Linux/macOS/Windows
 * machines without CJK fonts render crisp text with zero missing-glyph boxes.
 */
const ENGLISH_OVERLAYS: Record<string, EnglishTemplateOverlay> = {
  "geometry-basics": {
    title: "Geometry & Text Starter (No LaTeX)",
    description:
      "Zero-LaTeX starter template showcasing titles, shapes, arrows, shifts, and a lazy highlight box.",
    category: "Geometry",
    tags: ["No LaTeX", "Geometry", "Starter"],
    metaTitle: "Geometry & Text Starter (No LaTeX)",
    metaDescription:
      "Instant zero-LaTeX visual animation with shapes, arrows, and highlights",
    objectNames: {
      title_1: "Main Title",
      subtitle_1: "Subtitle",
      circle_1: "Cyan Circle",
      rect_1: "Rounded Card",
      arrow_1: "Mapping Arrow",
      caption_1: "Target Caption",
      highlight_1: "Highlight Box",
    },
    textContents: {
      title_1: "ManimStage Geometry Basics",
      subtitle_1: "No LaTeX Required - Instant Clean Manim Code",
      caption_1: "Target Area",
    },
    stepLabels: {
      step_1: "Fade in title & subtitle",
      step_2: "Create circle & rectangle",
      step_3: "Draw arrow & caption",
      step_4: "Short pause",
      step_5: "Shift circle & indicate arrow",
      step_6: "Draw highlight box",
      step_7: "Final hold",
    },
  },
  "quadratic-explorer": {
    title: "Quadratic Curves Explorer (No LaTeX)",
    description:
      "Compare y = x^2 against y = 0.5x^2 - 1 on 2D Axes with callout arrows and zero LaTeX.",
    category: "Graphs",
    tags: ["No LaTeX", "Quadratic", "Axes", "Graphs"],
    metaTitle: "Quadratic Curves Explorer (No LaTeX)",
    metaDescription:
      "Side-by-side comparison of standard and transformed quadratic curves",
    objectNames: {
      title_1: "Main Title",
      axes_1: "2D Axes",
      plot_base: "Base Curve x^2",
      plot_shifted: "Shifted Curve 0.5x^2 - 1",
      legend_1: "Legend: Base Curve",
      legend_2: "Legend: Shifted Curve",
      note_vertex: "Vertex Callout",
      arrow_vertex: "Vertex Arrow",
    },
    textContents: {
      title_1: "Quadratic Curves: Width & Vertical Shift",
      legend_1: "y = x^2",
      legend_2: "y = 0.5x^2 - 1",
      note_vertex: "Wider opening, vertex at (0, -1)",
    },
    stepLabels: {
      step_1: "Fade in title & axes",
      step_2: "Plot base parabola y = x^2",
      step_3: "Short pause",
      step_4: "Plot y = 0.5x^2 - 1",
      step_5: "Point out vertex shift",
      step_6: "Indicate transformed curve",
      step_7: "Final pause",
    },
  },
  "calculus-dynamic": {
    title: "Dynamic Area & Tangent (ValueTracker)",
    description:
      "3Blue1Brown-style live mathematical linkage: ValueTracker drives sweeping integral area, sliding curve dot, and screen-space tangent with zero LaTeX.",
    category: "Graphs",
    tags: ["No LaTeX", "ValueTracker", "Calculus", "3B1B"],
    metaTitle: "Dynamic Area & Tangent (ValueTracker)",
    metaDescription:
      "Live sweeping definite integral area and sliding tangent via ValueTracker + always_redraw",
    objectNames: {
      title_1: "Main Title",
      subtitle_1: "Subtitle",
      axes_1: "Main Axes",
      curve_1: "Curve 0.35x^2 - 1",
      tracker_t: "Tracker t",
      area_dyn: "Dynamic Area",
      dot_dyn: "Curve Dot",
      tan_dyn: "Dynamic Tangent",
    },
    textContents: {
      title_1: "Calculus: Dynamic Area & Tangent",
      subtitle_1: "ValueTracker + always_redraw Live Linkage",
    },
    stepLabels: {
      step_1: "Enter title & axes",
      step_2: "Plot curve 0.35x^2 - 1",
      step_3: "Show linked area, dot & tangent",
      step_4: "Sweep t from -2 to 2.2",
      step_5: "Observe right slope & area",
      step_6: "Sweep t back to 0.8",
      step_7: "Final hold",
    },
  },
  "tangent-analysis": {
    title: "Tangent Point & Brace Callout (No LaTeX)",
    description:
      "Showcases axes.c2p(1.5, -0.1) bound dot, dashed tangent line, scale emphasis, and curly Brace annotation without LaTeX.",
    category: "Graphs",
    tags: ["No LaTeX", "Tangent", "Dot", "Brace"],
    metaTitle: "Tangent Point & Brace Callout (No LaTeX)",
    metaDescription:
      "Geometric derivative callout with parabola, bound dot, dashed tangent, and brace",
    objectNames: {
      title_1: "Scene Title",
      axes_1: "Main Axes",
      parabola: "Parabola 0.4x^2 - 1",
      tangent_dot: "Tangent Dot (1.5, -0.1)",
      tangent_line: "Dashed Tangent",
      info_card: "Info Card",
      info_text: "Slope Label",
      callout_arrow: "Pointer Arrow",
      brace_card: "Curly Brace",
    },
    textContents: {
      title_1: "Parabola Tangent Point Analysis",
      info_text: "Point (1.5, -0.1)\nSlope k = 1.2",
    },
    braceLabels: {
      brace_card: "Local Linear Approx",
    },
    stepLabels: {
      step_1: "Enter title & axes",
      step_2: "Plot y = 0.4x^2 - 1",
      step_3: "Pop tangent dot & dashed tangent",
      step_4: "Reveal info card & pointer",
      step_5: "Show brace & scale dot",
      step_6: "Final pause",
    },
  },
  "number-line-interval": {
    title: "Number Line Interval & Color Shift (No LaTeX)",
    description:
      "Demonstrates NumberLine, closed interval endpoints, thick segment, curly Brace length label, and SetColor + Scale animations.",
    category: "Geometry",
    tags: ["No LaTeX", "NumberLine", "Interval", "Color"],
    metaTitle: "Number Line Interval & Color Shift (No LaTeX)",
    metaDescription:
      "Visual closed interval [-2, 3] on a real number line with dynamic color & scale",
    objectNames: {
      title_1: "Scene Title",
      subtitle_1: "Interval Subtitle",
      num_line: "Real Number Line",
      interval_seg: "Closed Interval",
      left_dot: "Left Endpoint -2",
      right_dot: "Right Endpoint 3",
      left_label: "Left Label",
      right_label: "Right Label",
      interval_brace: "Length Brace",
    },
    textContents: {
      title_1: "Number Line Interval Highlight",
      subtitle_1: "Closed Interval [-2, 3] Length & Endpoints",
      left_label: "a = -2",
      right_label: "b = 3",
    },
    braceLabels: {
      interval_brace: "Length = 5",
    },
    stepLabels: {
      step_1: "Fade in title & subtitle",
      step_2: "Create number line",
      step_3: "Draw interval & endpoints",
      step_4: "Fade in endpoint labels",
      step_5: "Reveal length brace",
      step_6: "Highlight color & scale endpoints",
      step_7: "Final hold",
    },
  },
  "sine-derivative": {
    title: "Sine Function & Derivative Morph",
    description:
      "Classic calculus demo pairing sin(x) and cos(x) curves with TransformMatchingTex formula morphing and a lazy highlight box.",
    category: "Derivation",
    tags: ["Calculus", "LaTeX", "Formula Morph", "Graphs"],
    metaTitle: "Sine Function & Derivative Morph",
    metaDescription:
      "Visual derivative derivation of (sin x)' = cos x with linked graphs",
    objectNames: {
      title_1: "Scene Title",
      axes_1: "Main Axes",
      graph_sin: "Sine Curve sin(x)",
      graph_cos: "Cosine Curve cos(x)",
      formula_sin: "Original Formula",
      formula_cos: "Derivative Formula",
      highlight_1: "Conclusion Highlight",
    },
    textContents: {
      title_1: "Sine Function and Its Derivative",
    },
    stepLabels: {
      step_1: "Fade in title",
      step_2: "Create 2D axes",
      step_3: "Plot sin(x) & write formula",
      step_4: "Observe original function",
      step_5: "Morph derivative & plot cos(x)",
      step_6: "Draw highlight box",
      step_7: "Indicate derivative formula",
      step_8: "Final pause",
    },
  },
  "pythagorean-proof": {
    title: "Pythagorean Theorem Derivation",
    description:
      "Multi-step MathTex derivation using chained TransformMatchingTex morphs, Circumscribe emphasis, and an example callout card.",
    category: "Derivation",
    tags: ["Derivation", "LaTeX", "Pythagorean", "Morph"],
    metaTitle: "Pythagorean Theorem Derivation",
    metaDescription:
      "Step-by-step algebraic rearrangement and square-root derivation of a^2 + b^2 = c^2",
    objectNames: {
      title_1: "Scene Title",
      eq_1: "Step 1: Standard Form",
      eq_2: "Step 2: Swap Sides",
      eq_3: "Step 3: Solve for c",
      arrow_note: "Callout Arrow",
      note_card: "Example Card",
      note_text: "Example Text",
    },
    textContents: {
      title_1: "Pythagorean Theorem Derivation",
      note_text: "Classic Triple: 3^2 + 4^2 = 5^2",
    },
    stepLabels: {
      step_1: "Enter title & write equation",
      step_2: "Observe standard form",
      step_3: "Rearrange sides",
      step_4: "Short transition wait",
      step_5: "Take square root for c",
      step_6: "Circumscribe final formula",
      step_7: "Show numeric example card",
      step_8: "Final pause",
    },
  },
  "euler-shorts": {
    title: "Beauty of Euler's Formula (9:16 Shorts)",
    description:
      "Vertical 9:16 portrait template featuring the complex unit circle, rotating radius vector, and Euler's formula morphing into e^(i*pi) + 1 = 0.",
    category: "Vertical Shorts",
    tags: ["9:16 Vertical", "LaTeX", "Euler", "Shorts"],
    metaTitle: "Beauty of Euler's Formula (9:16 Shorts)",
    metaDescription:
      "Vertical 9:16 complex unit circle and Euler's identity morph showcase",
    objectNames: {
      title_1: "Vertical Title",
      subtitle_1: "Subtitle",
      axes_1: "Complex Plane Axes",
      unit_circle: "Unit Circle",
      radius_arrow: "Radius Vector",
      euler_dot: "Point e^(i*theta)",
      minus_one_dot: "Point -1 on Real Axis",
      formula_euler: "Euler's Formula",
      formula_identity: "Euler's Identity",
      caption_pi: "Bottom Caption",
    },
    textContents: {
      title_1: "Beauty of Euler's Formula",
      subtitle_1: "Unit Circle on Complex Plane",
      caption_pi: "At theta = pi, we land on -1",
    },
    stepLabels: {
      step_1: "Fade in portrait title",
      step_2: "Draw complex axes & unit circle",
      step_3: "Show vector, dot & Euler formula",
      step_4: "Pause to observe",
      step_5: "Mark -1 at theta = pi",
      step_6: "Morph into Euler's identity",
      step_7: "Circumscribe identity",
      step_8: "Final hold",
    },
  },
};

function cloneDocument(doc: SceneDocument): SceneDocument {
  return JSON.parse(JSON.stringify(doc)) as SceneDocument;
}

/**
 * Applies a read-only pure-ASCII English overlay when `lang === "en"`,
 * or returns an untouched deep clone of the original Chinese template when `lang === "zh"`.
 */
export function localizeTemplateDescriptor(
  template: TemplateDescriptor,
  lang: Language,
): TemplateDescriptor {
  const clonedDoc = cloneDocument(template.document);
  if (lang === "zh") {
    return {
      ...template,
      tags: [...template.tags],
      document: clonedDoc,
    };
  }

  const overlay = ENGLISH_OVERLAYS[template.id];
  if (!overlay) {
    return {
      ...template,
      tags: [...template.tags],
      document: clonedDoc,
    };
  }

  clonedDoc.meta.title = overlay.metaTitle;
  clonedDoc.meta.description = overlay.metaDescription;

  for (const obj of clonedDoc.objects) {
    if (overlay.objectNames[obj.id]) {
      obj.name = overlay.objectNames[obj.id];
    }
    if (obj.type === "text" && overlay.textContents[obj.id] !== undefined) {
      obj.props.content = overlay.textContents[obj.id];
    }
    if (
      obj.type === "brace" &&
      !obj.props.labelIsLatex &&
      overlay.braceLabels &&
      overlay.braceLabels[obj.id] !== undefined
    ) {
      obj.props.label = overlay.braceLabels[obj.id];
    }
  }

  for (const step of clonedDoc.timeline) {
    if (overlay.stepLabels[step.id]) {
      step.label = overlay.stepLabels[step.id];
    }
  }

  return {
    ...template,
    title: overlay.title,
    description: overlay.description,
    category: overlay.category,
    tags: [...overlay.tags],
    document: clonedDoc,
  };
}
