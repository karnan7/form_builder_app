import { useNavigate } from "react-router";
import { toast } from "sonner";
import {
  MoreVertical,
  Heart,
  Pencil,
  Copy,
  BarChart3,
  Inbox,
  Link2,
  Archive,
  ArchiveRestore,
  Trash2,
  Globe,
  CircleDashed,
} from "lucide-react";
import { Card } from "../ui/Card";
import { Badge } from "../ui/Feedback";
import { Dropdown, MenuItem, MenuDivider } from "../ui/Dropdown";
import { cn, timeAgo, hexToRgba } from "../../lib/utils";
import { CardDecor } from "../dashboard/CardDecor";
import type { Form, FormUpdate } from "../../types/form";

// Curated, muted palette + motif. Picked by a hash of the form id rather than
// by grid position, so a card keeps its colour as the list is filtered,
// sorted or paged.
const STRIP = [
  { color: "#0c8b7c", decor: "e" },
  { color: "#4f7cc0", decor: "b" },
  { color: "#7e6cc0", decor: "a" },
  { color: "#c79235", decor: "c" },
  { color: "#c2706a", decor: "d" },
  { color: "#2f9e8a", decor: "a" },
  { color: "#5e7fb8", decor: "c" },
  { color: "#b06ca0", decor: "b" },
] as const;

const hash = (s: string) =>
  [...s].reduce((h, c) => Math.trunc(h * 31 + (c.codePointAt(0) ?? 0)), 0);

type FormCardProps = {
  form: Form;
  onDuplicate: (id: string) => void;
  onRequestDelete: (form: Form) => void;
  onPatch: (id: string, data: FormUpdate) => void;
};

const FormCard = ({
  form,
  onDuplicate,
  onRequestDelete,
  onPatch,
}: Readonly<FormCardProps>) => {
  const navigate = useNavigate();
  const strip = STRIP[Math.abs(hash(form.id)) % STRIP.length];
  const accent = strip.color;
  const published = form.status === "published";

  const copyLink = async () => {
    const url = `${window.location.origin}/f/${form.slug}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Public link copied");
    } catch {
      toast.error("Couldn't copy the link");
    }
  };

  return (
    <Card hover className="group relative flex cursor-pointer flex-col">
      {/* Soft tinted strip with a single subtle corner motif */}
      <div
        className="relative h-30 w-full overflow-hidden rounded-t-2xl"
        style={{
          background: `linear-gradient(135deg, ${hexToRgba(accent, 0.14)}, ${hexToRgba(accent, 0.05)})`,
        }}
      >
        <div className="pointer-events-none absolute -bottom-2 right-0 opacity-55">
          <CardDecor
            variant={strip.decor}
            color={accent}
            className="h-30 w-30"
          />
        </div>
        <button
          type="button"
          onClick={() => onPatch(form.id, { isFavorite: !form.isFavorite })}
          className={cn(
            // No chip behind the icon, so the colour alone carries the state.
            // z-10 keeps it above the title's stretched click overlay.
            "absolute right-3 top-3 z-10 grid h-8 w-8 place-items-center transition-colors",
            form.isFavorite
              ? "text-red-600 dark:text-red-400"
              : "text-muted hover:text-red-400",
          )}
          aria-label={
            form.isFavorite ? "Remove from favorites" : "Add to favorites"
          }
          aria-pressed={form.isFavorite}
        >
          <Heart className={cn("h-5 w-5", form.isFavorite && "fill-current")} />
        </button>
        <div className="absolute left-3 top-3">
          <Badge variant={published ? "green" : "gray"}>
            {published ? (
              <Globe className="h-3 w-3" />
            ) : (
              <CircleDashed className="h-3 w-3" />
            )}
            {published ? "Published" : "Draft"}
          </Badge>
        </div>
      </div>

      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-start justify-between gap-2">
          <button
            type="button"
            onClick={() => navigate(`/builder/${form.id}`)}
            className="line-clamp-1 text-left text-base font-semibold text-fg transition-colors after:absolute after:inset-0 after:content-[''] group-hover:text-brand-600"
          >
            {form.title}
          </button>

          <Dropdown
            trigger={
              <span className="block rounded-lg p-1 text-muted opacity-0 transition hover:bg-surface-2 group-hover:opacity-100 group-focus-within:opacity-100 pointer-coarse:opacity-100">
                <MoreVertical className="h-4 w-4" />
              </span>
            }
          >
            <MenuItem
              icon={Pencil}
              onClick={() => navigate(`/builder/${form.id}`)}
            >
              Edit
            </MenuItem>
            <MenuItem
              icon={BarChart3}
              onClick={() => navigate(`/forms/${form.id}/analytics`)}
            >
              Analytics
            </MenuItem>
            <MenuItem
              icon={Inbox}
              onClick={() => navigate(`/forms/${form.id}/responses`)}
            >
              Responses
            </MenuItem>
            <MenuItem icon={Copy} onClick={() => onDuplicate(form.id)}>
              Duplicate
            </MenuItem>
            {published && (
              <MenuItem icon={Link2} onClick={copyLink}>
                Copy link
              </MenuItem>
            )}
            <MenuDivider />
            <MenuItem
              icon={form.isArchived ? ArchiveRestore : Archive}
              onClick={() => onPatch(form.id, { isArchived: !form.isArchived })}
            >
              {form.isArchived ? "Unarchive" : "Archive"}
            </MenuItem>
            <MenuItem
              icon={Trash2}
              danger
              onClick={() => onRequestDelete(form)}
            >
              Delete
            </MenuItem>
          </Dropdown>
        </div>

        {/* A fixed min-h (slightly taller than the 4-line clamp needs, for
            breathing room below the text) keeps every card the same height,
            so the footers line up across a row. */}
        <p className="mt-1.5 mb-5 line-clamp-4 min-h-25 text-sm text-muted">
          {form.description || "No description yet."}
        </p>

        <div className="mt-auto flex items-center justify-between border-t border-default pt-3.5 text-xs text-muted">
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1">
              <Inbox className="h-3.5 w-3.5" /> {form.responseCount ?? 0}
            </span>
            <span className="flex items-center gap-1">
              <BarChart3 className="h-3.5 w-3.5" /> {form.views ?? 0}
            </span>
          </div>
          <span>{timeAgo(form.updatedAt)}</span>
        </div>
      </div>
    </Card>
  );
};

export default FormCard;
