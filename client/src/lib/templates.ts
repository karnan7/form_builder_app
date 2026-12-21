import { createField, createOption } from "./fieldTypes";
import type {
  FormTemplate,
  Question,
  QuestionType,
  TemplateFilter,
} from "../types/form";

/**
 * What a template may override on a fresh field. `options` is the one that
 * doesn't match `Question`: templates list choices as plain strings and this
 * helper turns them into `QuestionOption`s.
 */
type FieldOverrides = Partial<Omit<Question, "id" | "type" | "options">> & {
  options?: string[];
};

/** Apply field overrides onto a fresh field of the given type. */
function field(type: QuestionType, overrides: FieldOverrides = {}): Question {
  const { options, ...rest } = overrides;
  const base = createField(type);

  return {
    ...base,
    ...rest,
    // Derived from the parent's id, so option ids stay unique per form without
    // another counter — and readable in the response table.
    options: options
      ? options.map((label) =>
          createOption(label, `${base.id}_${label}`.replace(/\s+/g, "_")),
        )
      : base.options,
  };
}

/**
 * Curated starter templates. Each builds a complete form definition ready to
 * drop into the builder.
 */
export const TEMPLATES: FormTemplate[] = [
  {
    id: "feedback",
    name: "Customer Feedback",
    category: "Feedback",
    gradient: "from-brand-500 to-violet-600",
    description: "Collect satisfaction ratings and open feedback.",
    build: () => ({
      title: "Customer Feedback Survey",
      description: "We'd love to hear about your experience.",
      theme: "modern",
      questions: [
        field("heading", { content: "Tell us how we did" }),
        field("short_text", { label: "Your name", required: true }),
        field("email", { label: "Email address", required: true }),
        field("rating", {
          label: "Overall, how satisfied are you?",
          required: true,
        }),
        field("single_select", {
          label: "How likely are you to recommend us?",
          options: ["Very likely", "Likely", "Neutral", "Unlikely"],
        }),
        field("long_text", { label: "What can we improve?" }),
      ],
    }),
  },
  {
    id: "employee",
    name: "Employee Satisfaction",
    category: "HR",
    gradient: "from-emerald-500 to-teal-600",
    description: "Measure team morale and engagement.",
    build: () => ({
      title: "Employee Satisfaction Survey",
      description: "Your honest feedback helps us build a better workplace.",
      theme: "corporate",
      questions: [
        field("rating", {
          label: "How happy are you at work?",
          required: true,
        }),
        field("single_select", {
          label: "Do you feel valued?",
          options: ["Always", "Often", "Sometimes", "Rarely"],
        }),
        field("multi_select", {
          label: "What would improve your experience?",
          options: [
            "Compensation",
            "Flexibility",
            "Growth",
            "Recognition",
            "Tools",
          ],
        }),
        field("long_text", { label: "Any additional comments?" }),
      ],
    }),
  },
  {
    id: "restaurant",
    name: "Restaurant Feedback",
    category: "Feedback",
    gradient: "from-amber-200 to-orange-300",
    description: "Rate food, service and ambience.",
    build: () => ({
      title: "Restaurant Feedback",
      description: "Thanks for dining with us!",
      theme: "gradient",
      questions: [
        field("rating", { label: "Rate the food", required: true }),
        field("rating", { label: "Rate the service", required: true }),
        field("single_select", {
          label: "How was the ambience?",
          options: ["Excellent", "Good", "Average", "Poor"],
        }),
        field("yes_no", { label: "Would you visit again?" }),
        field("long_text", { label: "Tell us more" }),
      ],
    }),
  },
  {
    id: "course",
    name: "Course Evaluation",
    category: "Education",
    gradient: "from-sky-500 to-blue-600",
    description: "Gather feedback on a course or instructor.",
    build: () => ({
      title: "Course Evaluation",
      description: "Help us improve this course.",
      theme: "minimal",
      questions: [
        field("short_text", { label: "Course name", required: true }),
        field("rating", { label: "Rate the overall course", required: true }),
        field("rating", { label: "Rate the instructor" }),
        field("single_select", {
          label: "Was the pace right?",
          options: ["Too slow", "Just right", "Too fast"],
        }),
        field("long_text", { label: "Suggestions for improvement" }),
      ],
    }),
  },
  {
    id: "conference",
    name: "Conference Registration",
    category: "Events",
    gradient: "from-pink-200 to-rose-300",
    description: "Register attendees for an event.",
    build: () => ({
      title: "Conference Registration",
      description: "Secure your spot at our annual conference.",
      theme: "modern",
      questions: [
        field("short_text", { label: "Full name", required: true }),
        field("email", { label: "Email", required: true }),
        field("phone", { label: "Phone number" }),
        field("dropdown", {
          label: "Ticket type",
          required: true,
          options: ["General", "VIP", "Student"],
        }),
        field("multi_select", {
          label: "Which sessions interest you?",
          options: ["Keynote", "Workshops", "Networking", "Panels"],
        }),
        field("yes_no", { label: "Do you have dietary restrictions?" }),
      ],
    }),
  },
  {
    id: "job",
    name: "Job Application",
    category: "HR",
    gradient: "from-indigo-200 to-purple-300",
    description: "Collect candidate applications.",
    build: () => ({
      title: "Job Application",
      description: "We're excited to learn more about you.",
      theme: "corporate",
      questions: [
        field("short_text", { label: "Full name", required: true }),
        field("email", { label: "Email", required: true }),
        field("phone", { label: "Phone", required: true }),
        field("url", { label: "Portfolio / LinkedIn" }),
        field("dropdown", {
          label: "Role applying for",
          required: true,
          options: ["Engineering", "Design", "Product", "Marketing", "Sales"],
        }),
        field("file", { label: "Upload your résumé" }),
        field("long_text", { label: "Why do you want to join us?" }),
      ],
    }),
  },
  {
    id: "support",
    name: "Customer Support Survey",
    category: "Feedback",
    gradient: "from-cyan-500 to-sky-600",
    description: "Measure support quality after a ticket.",
    build: () => ({
      title: "Customer Support Survey",
      description: "How did we do resolving your issue?",
      theme: "modern",
      questions: [
        field("rating", {
          label: "How would you rate the support you received?",
          required: true,
        }),
        field("single_select", {
          label: "Was your issue resolved?",
          options: ["Fully", "Partially", "Not at all"],
        }),
        field("number", { label: "How many contacts did it take?" }),
        field("long_text", { label: "Anything else you'd like to share?" }),
      ],
    }),
  },
  {
    id: "lead",
    name: "Lead Generation",
    category: "Marketing",
    gradient: "from-fuchsia-200 to-pink-300",
    description: "Capture qualified leads.",
    build: () => ({
      title: "Get in Touch",
      description: "Tell us about your needs and we'll be in touch.",
      theme: "glassmorphism",
      questions: [
        field("short_text", { label: "Name", required: true }),
        field("email", { label: "Work email", required: true }),
        field("short_text", { label: "Company" }),
        field("dropdown", {
          label: "Company size",
          options: ["1-10", "11-50", "51-200", "200+"],
        }),
        field("long_text", { label: "How can we help?" }),
      ],
    }),
  },
];

/** Derived from the templates, so a new category shows up without an edit. */
export const TEMPLATE_CATEGORIES: TemplateFilter[] = [
  "All",
  ...new Set(TEMPLATES.map((t) => t.category)),
];
