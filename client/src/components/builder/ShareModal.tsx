import { toast } from "sonner";
import { Copy, ExternalLink, Globe, Code2 } from "lucide-react";
import type { FormDetail } from "../../types/form";
import { Modal } from "../ui/Modal";
import { Button } from "../ui/Button";

export type ShareModalProps = {
  open: boolean;
  onClose: () => void;
  form: FormDetail;
};

export function ShareModal({ open, onClose, form }: Readonly<ShareModalProps>) {
  const url = `${window.location.origin}/f/${form.slug}`;
  const embed = `<iframe src="${url}" width="100%" height="700" frameborder="0"></iframe>`;

  const copy = async (text: string, label: string) => {
    await navigator.clipboard.writeText(text);
    toast.success(`${label} copied`);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Share your form"
      description="Anyone with the link can respond."
      size="md"
    >
      {form.status === "published" ? (
        <div className="space-y-4">
          <div>
            <span className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-fg">
              <Globe className="h-4 w-4" /> Public link
            </span>
            <div className="flex gap-2">
              <input
                readOnly
                value={url}
                aria-label="Public link"
                className="h-10 flex-1 rounded-xl border border-default bg-surface-2 px-3 text-sm text-fg"
              />
              <Button
                variant="secondary"
                size="icon"
                onClick={() => void copy(url, "Link")}
                aria-label="Copy link"
              >
                <Copy className="h-4 w-4" />
              </Button>
              <Button
                variant="secondary"
                size="icon"
                onClick={() => window.open(url, "_blank")}
                aria-label="Open form"
              >
                <ExternalLink className="h-4 w-4" />
              </Button>
            </div>
          </div>

          <div>
            <span className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-fg">
              <Code2 className="h-4 w-4" /> Embed code
            </span>
            <div className="flex gap-2">
              <input
                readOnly
                value={embed}
                aria-label="Embed code"
                className="h-10 flex-1 rounded-xl border border-default bg-surface-2 px-3 font-mono text-xs text-muted"
              />
              <Button
                variant="secondary"
                size="icon"
                onClick={() => void copy(embed, "Embed code")}
                aria-label="Copy embed code"
              >
                <Copy className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-900/20 dark:text-amber-200">
          Publish this form first to start collecting responses.
        </div>
      )}
    </Modal>
  );
}
