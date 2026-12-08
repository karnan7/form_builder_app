import {
  Type,
  AlignLeft,
  Mail,
  Phone,
  Hash,
  ChevronDownSquare,
  CircleDot,
  CheckSquare,
  Calendar,
  Star,
  Upload,
  ToggleLeft,
  MapPin,
  Link as LinkIcon,
  Lock,
  Minus,
  Heading,
  Pilcrow,
  Image as ImageIcon,
  type LucideIcon,
} from "lucide-react";
import type {
  FieldGroupId,
  Question,
  QuestionOption,
  QuestionType,
} from "../types/form";

export type FieldDef = {
  label: string;
  icon: LucideIcon;
  group: FieldGroupId;
  hasOptions: boolean;
  placeholder?: string;
  /** Collects no answer: skipped by validation, the renderer and the exports. */
  static?: boolean;
};

export const FIELD_DEFS: Record<QuestionType, FieldDef> = {
  short_text: {
    label: "Short Text",
    icon: Type,
    group: "input",
    hasOptions: false,
    placeholder: "Type your answer",
  },
  long_text: {
    label: "Long Text",
    icon: AlignLeft,
    group: "input",
    hasOptions: false,
    placeholder: "Type your answer",
  },
  email: {
    label: "Email",
    icon: Mail,
    group: "input",
    hasOptions: false,
    placeholder: "name@example.com",
  },
  phone: {
    label: "Phone",
    icon: Phone,
    group: "input",
    hasOptions: false,
    placeholder: "+1 (555) 000-0000",
  },
  number: {
    label: "Number",
    icon: Hash,
    group: "input",
    hasOptions: false,
    placeholder: "0",
  },
  url: {
    label: "URL",
    icon: LinkIcon,
    group: "input",
    hasOptions: false,
    placeholder: "https://",
  },
  password: {
    label: "Password",
    icon: Lock,
    group: "input",
    hasOptions: false,
    placeholder: "••••••••",
  },
  address: {
    label: "Address",
    icon: MapPin,
    group: "input",
    hasOptions: false,
    placeholder: "Street address",
  },
  dropdown: {
    label: "Dropdown",
    icon: ChevronDownSquare,
    group: "choice",
    hasOptions: true,
  },
  radio: {
    label: "Multiple Choice",
    icon: CircleDot,
    group: "choice",
    hasOptions: true,
  },
  checkbox: {
    label: "Checkboxes",
    icon: CheckSquare,
    group: "choice",
    hasOptions: true,
  },
  yes_no: {
    label: "Yes / No",
    icon: ToggleLeft,
    group: "choice",
    hasOptions: false,
  },
  date: {
    label: "Date Picker",
    icon: Calendar,
    group: "advanced",
    hasOptions: false,
  },
  rating: { label: "Rating", icon: Star, group: "advanced", hasOptions: false },
  file: {
    label: "File Upload",
    icon: Upload,
    group: "advanced",
    hasOptions: false,
  },
  section: {
    label: "Section Divider",
    icon: Minus,
    group: "layout",
    hasOptions: false,
    static: true,
  },
  heading: {
    label: "Heading",
    icon: Heading,
    group: "layout",
    hasOptions: false,
    static: true,
  },
  paragraph: {
    label: "Paragraph",
    icon: Pilcrow,
    group: "layout",
    hasOptions: false,
    static: true,
  },
  image: {
    label: "Image Block",
    icon: ImageIcon,
    group: "layout",
    hasOptions: false,
    static: true,
  },
};

export const FIELD_GROUPS: { id: FieldGroupId; label: string }[] = [
  { id: "input", label: "Inputs" },
  { id: "choice", label: "Choices" },
  { id: "advanced", label: "Advanced" },
  { id: "layout", label: "Layout" },
];

/** `Object.keys` widens to `string[]`, so re-narrow once and reuse. */
const ALL_TYPES = Object.keys(FIELD_DEFS) as QuestionType[];

export const STATIC_TYPES = ALL_TYPES.filter((t) => FIELD_DEFS[t].static);
export const OPTION_TYPES = ALL_TYPES.filter((t) => FIELD_DEFS[t].hasOptions);

export function isStatic(type: QuestionType) {
  return STATIC_TYPES.includes(type);
}

export function hasOptions(type: QuestionType) {
  return FIELD_DEFS[type].hasOptions;
}

let counter = 0;
function uid(prefix = "q") {
  counter += 1;
  return `${prefix}_${Date.now().toString(36)}_${counter}`;
}

/** Starter copy for the layout types; `image` holds a src, so it stays empty. */
const DEFAULT_CONTENT: Partial<Record<QuestionType, string>> = {
  heading: "Section heading",
  paragraph: "Add a short description to guide your respondents.",
};

export function createOption(label: string, id = uid("opt")): QuestionOption {
  return { id, label, value: "" };
}

/** Build a fresh question object with sensible defaults for its type. */
export function createField(type: QuestionType): Question {
  const def = FIELD_DEFS[type];

  return {
    id: uid(),
    // A static block's label is its name in the outline, so it needs no
    // "question" suffix — nobody answers a divider.
    label: def.static ? def.label : `${def.label} question`,
    type,
    placeholder: def.placeholder ?? "",
    description: "",
    helpText: "",
    required: false,
    defaultValue: "",
    options: def.hasOptions
      ? [1, 2, 3].map((n) => createOption(`Option ${n}`))
      : [],
    content: DEFAULT_CONTENT[type] ?? "",
    validation: {
      minLength: null,
      maxLength: null,
      min: null,
      max: null,
      pattern: "",
      message: "",
    },
  };
}

export { uid };
