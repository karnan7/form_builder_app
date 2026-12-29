import { useState } from "react";
import { toast } from "sonner";
import { Sparkles } from "lucide-react";
import type { GeneratedForm } from "../../types/ai";
import { aiApi } from "../../services/aiApi";
import { getErrorMessage } from "../../lib/errors";
import { Modal } from "../ui/Modal";
import { Button } from "../ui/Button";
import { Textarea } from "../ui/Input";

/** Matches the server's `generateBody`, so the button gates what it would reject. */
const MIN_PROMPT = 10;
const MAX_PROMPT = 500;

const EXAMPLES = [
  "Customer feedback survey for a coffee shop",
  "Job application for a junior frontend developer",
  "Event registration with dietary preferences",
  "Post-workshop feedback for a design course",
];

export type AiPromptModalProps = {
  open: boolean;
  onClose: () => void;
  /** Receives the draft; the caller decides what to do with it. */
  onGenerated: (draft: GeneratedForm) => void;
};

export function AiPromptModal({
  open,
  onClose,
  onGenerated,
}: Readonly<AiPromptModalProps>) {
  const [prompt, setPrompt] = useState("");
  const [generating, setGenerating] = useState(false);

  const close = () => {
    if (generating) return;
    setPrompt("");
    onClose();
  };

  const submit = async () => {
    setGenerating(true);
    try {
      const draft = await aiApi.generate(prompt.trim());
      onGenerated(draft);
      setPrompt("");
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setGenerating(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={close}
      size="lg"
      title={
        <span className="flex items-center gap-2">
          <Sparkles className="h-4.5 w-4.5 text-brand-500" />
          Generate with AI
        </span>
      }
      description="Describe the form you need. You can edit everything afterwards."
      footer={
        <>
          <Button variant="secondary" onClick={close} disabled={generating}>
            Cancel
          </Button>
          <Button
            onClick={() => void submit()}
            loading={generating}
            disabled={prompt.trim().length < MIN_PROMPT}
          >
            <Sparkles className="h-4 w-4" /> Generate
          </Button>
        </>
      }
    >
      <Textarea
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
        maxLength={MAX_PROMPT}
        disabled={generating}
        rows={4}
        autoFocus
        placeholder="A customer feedback survey for a coffee shop, with a rating and a question about what we could do better"
      />

      <div className="mt-2 flex items-center justify-between gap-3">
        <p className="text-xs text-muted">
          The more specific the description, the better the form.
        </p>
        <span className="shrink-0 text-xs tabular-nums text-muted/70">
          {prompt.trim().length}/{MAX_PROMPT}
        </span>
      </div>

      <div className="mt-4">
        <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">
          Try one of these
        </p>
        <div className="flex flex-wrap gap-1.5">
          {EXAMPLES.map((example) => (
            <button
              key={example}
              type="button"
              disabled={generating}
              onClick={() => setPrompt(example)}
              className="rounded-full border border-default px-3 py-1.5 text-xs text-muted transition-colors hover:border-brand-300 hover:text-fg disabled:opacity-60"
            >
              {example}
            </button>
          ))}
        </div>
      </div>
    </Modal>
  );
}
