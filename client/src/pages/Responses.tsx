import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useNavigate, useParams } from "react-router";
import { toast } from "sonner";
import {
  Download,
  Search,
  Trash2,
  Inbox,
  Clock,
  Mail,
  CalendarDays,
} from "lucide-react";
import type {
  AnswerValue,
  FormDetail,
  FormResponse,
  Question,
} from "../types/form";
import { formApi } from "../services/formApi";
import { responseApi } from "../services/responseApi";
import { useDebounce } from "../hooks/useDebounce";
import { isStatic } from "../lib/fieldTypes";
import { getErrorMessage } from "../lib/errors";
import { toCsv } from "../lib/csv";
import {
  cn,
  downloadBlob,
  formatDate,
  formatDuration,
  timeAgo,
} from "../lib/utils";
import { FormPageHeader } from "../components/forms/FormPageHeader";
import { StatCard } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import { Input } from "../components/ui/Input";
import Avatar from "../components/ui/Avatar";
import { Drawer } from "../components/ui/Drawer";
import { ConfirmModal } from "../components/ui/Modal";
import { EmptyState, PageLoader } from "../components/ui/Feedback";

/** Columns beyond the first few would wrap; the drawer shows the rest. */
const PREVIEW_COLUMNS = 3;

/** An answer as one line of text, for the table, the search and the CSV. */
function answerText(value: AnswerValue): string {
  if (value === undefined) return "";
  if (Array.isArray(value)) return value.join(", ");
  return String(value);
}

const byId = (response: FormResponse) =>
  new Map(response.answers.map((a) => [a.questionId, a.value]));

export default function Responses() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [form, setForm] = useState<FormDetail | null>(null);
  const [responses, setResponses] = useState<FormResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchInput, setSearchInput] = useState("");
  const search = useDebounce(searchInput, 300);
  const [active, setActive] = useState<FormResponse | null>(null);
  const [toDelete, setToDelete] = useState<FormResponse | null>(null);

  useEffect(() => {
    if (!id) return;
    let live = true;

    Promise.all([formApi.get(id), responseApi.list(id)])
      .then(([loadedForm, loadedResponses]) => {
        if (!live) return;
        setForm(loadedForm);
        setResponses(loadedResponses);
      })
      .catch((err: unknown) => {
        if (!live) return;
        toast.error(getErrorMessage(err));
        void navigate("/forms");
      })
      .finally(() => live && setLoading(false));

    return () => {
      live = false;
    };
    // `navigate` is stable; re-running on it would refetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  /** Layout blocks collect nothing, so they're not columns. */
  const questions = useMemo(
    () => form?.questions.filter((q) => !isStatic(q.type)) ?? [],
    [form],
  );

  const filtered = useMemo(() => {
    if (!search.trim()) return responses;
    const needle = search.toLowerCase();

    return responses.filter((r) => {
      const haystack = [
        r.email ?? "", // 1. Collect the email and all answers - eg ["Asha@mail.com", "Asha", "Kochi"]
        ...r.answers.map((a) => answerText(a.value)),
      ];
      return haystack.join(" ").toLowerCase().includes(needle); // // 2. .join(" ") makes one string - "Asha@mail.com Asha Kochi"
      // 3. .toLowerCase()
      // "asha@mail.com asha kochi"

      // 4. .includes("kochi")
      // true
    });
    // Joining everything means one .includes() check covers the email and every answer.
  }, [responses, search]);

  const stats = useMemo(() => {
    const total = responses.length;
    const totalTime = responses.reduce((sum, r) => sum + r.completionTime, 0);

    return {
      total,
      avgTime: total ? Math.round(totalTime / total) : 0,
      withEmail: responses.filter((r) => r.email).length,
      latest: responses.reduce<string | null>(
        (newest, r) =>
          newest === null || r.submittedAt > newest ? r.submittedAt : newest,
        null,
      ),
    };
  }, [responses]);

  const exportCsv = () => {
    if (!form) return;

    const header = ["Submitted", "Completion time (s)", "Email"].concat(
      questions.map((q) => q.label),
    );
    const rows = filtered.map((r) => {
      const answers = byId(r);
      return [
        r.submittedAt,
        String(r.completionTime),
        r.email ?? "",
        ...questions.map((q) => answerText(answers.get(q.id))),
      ];
    });

    downloadBlob(
      toCsv([header, ...rows]),
      `${form.slug || "responses"}.csv`,
      "text/csv;charset=utf-8",
    );
    toast.success(`Exported ${rows.length} responses`);
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    const target = toDelete;
    setToDelete(null);
    setActive((prev) => (prev?.id === target.id ? null : prev)); // Closes the drawer if it was showing this response.
    setResponses((prev) => prev.filter((r) => r.id !== target.id));

    try {
      await responseApi.remove(target.id);
      toast.success("Response deleted");
    } catch (err) {
      toast.error(getErrorMessage(err));
      // Put it back: the optimistic removal was wrong.
      setResponses((prev) =>
        [...prev, target].toSorted((a, b) =>
          b.submittedAt.localeCompare(a.submittedAt),
        ),
      );
    }
  };

  if (loading) return <PageLoader label="Loading responses…" />;
  if (!form) return null;

  const previewColumns = questions.slice(0, PREVIEW_COLUMNS);

  let listContent: ReactNode;
  if (responses.length === 0) {
    listContent = (
      <EmptyState
        icon={Inbox}
        title="No responses yet"
        description="Share the form's link and submissions will appear here."
      />
    );
  } else if (filtered.length === 0) {
    listContent = (
      <EmptyState
        icon={Search}
        title="No matches"
        description={`Nothing in these responses matches "${search}".`}
      />
    );
  } else {
    listContent = (
      <ResponsesTable
        responses={filtered}
        columns={previewColumns}
        onOpen={setActive}
        onDelete={setToDelete}
      />
    );
  }

  return (
    <div>
      <FormPageHeader
        form={form}
        right={
          <Button
            variant="secondary"
            size="sm"
            onClick={exportCsv}
            disabled={filtered.length === 0}
          >
            <Download className="h-4 w-4" />
            <span className="hidden sm:inline">Export CSV</span>
          </Button>
        }
      />

      <div className="mx-auto max-w-7xl px-4 py-8 lg:px-8">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard icon={Inbox} label="Responses" value={stats.total} />
          <StatCard
            icon={Clock}
            label="Avg. completion"
            value={formatDuration(stats.avgTime)}
            accent="green"
          />
          <StatCard
            icon={Mail}
            label="With email"
            value={stats.withEmail}
            accent="amber"
          />
          <StatCard
            icon={CalendarDays}
            label="Latest"
            value={stats.latest ? timeAgo(stats.latest) : "—"}
            accent="pink"
          />
        </div>

        <div className="mt-6 flex items-center gap-3">
          <div className="relative flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search answers…"
              className="pl-9"
              aria-label="Search responses"
            />
          </div>
          {search && (
            <p className="text-sm text-muted">
              {filtered.length} of {responses.length}
            </p>
          )}
        </div>

        <div className="mt-4">{listContent}</div>
      </div>

      <Drawer
        open={active !== null}
        onClose={() => setActive(null)}
        title="Response"
        subtitle={
          active
            ? `${formatDate(active.submittedAt)} · ${formatDuration(active.completionTime)} to complete`
            : undefined
        }
        width="max-w-lg"
        footer={
          active && (
            <Button
              variant="danger"
              size="sm"
              onClick={() => setToDelete(active)}
            >
              <Trash2 className="h-4 w-4" /> Delete response
            </Button>
          )
        }
      >
        {active && <ResponseDetail response={active} questions={questions} />}
      </Drawer>

      <ConfirmModal
        open={toDelete !== null}
        onClose={() => setToDelete(null)}
        onConfirm={() => void confirmDelete()}
        title="Delete this response?"
        description="The answers will be permanently removed. This cannot be undone."
        confirmText="Delete"
        danger
      />
    </div>
  );
}

type ResponsesTableProps = {
  responses: FormResponse[];
  columns: Question[];
  onOpen: (response: FormResponse) => void;
  onDelete: (response: FormResponse) => void;
};

function ResponsesTable({
  responses,
  columns,
  onOpen,
  onDelete,
}: Readonly<ResponsesTableProps>) {
  return (
    // `relative`: the sr-only label is absolute, and without a positioned
    // ancestor it escapes this scroller and widens the whole page.
    <div className="relative overflow-x-auto rounded-2xl border border-default bg-surface">
      <table className="w-full min-w-3xl text-left text-sm">
        <thead className="border-b border-default text-xs uppercase tracking-wide text-muted">
          <tr>
            <th scope="col" className="px-4 py-3 font-semibold">
              Respondent
            </th>
            {columns.map((q) => (
              <th
                key={q.id}
                scope="col"
                className="max-w-56 truncate px-4 py-3 font-semibold"
              >
                {q.label}
              </th>
            ))}
            <th scope="col" className="px-4 py-3 font-semibold">
              Submitted
            </th>
            <th scope="col" className="px-4 py-3">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>

        <tbody>
          {responses.map((r) => {
            const answers = byId(r);
            // Falls back to the email, then to nothing — a form that collects
            // neither still needs a label in the first column.
            const name =
              answerText(answers.get(columns[0]?.id ?? "")) || r.email || "";

            return (
              <tr
                key={r.id}
                onClick={() => onOpen(r)}
                className="group cursor-pointer border-b border-default/60 transition-colors last:border-0 hover:bg-surface-2"
              >
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2.5">
                    <Avatar name={name || "?"} color="#0c8b7c" size="sm" />
                    <div className="min-w-0">
                      <p className="truncate font-medium text-fg">
                        {name || "Anonymous"}
                      </p>
                      {r.email && (
                        <p className="truncate text-xs text-muted">{r.email}</p>
                      )}
                    </div>
                  </div>
                </td>

                {columns.map((q) => (
                  <td
                    key={q.id}
                    className="max-w-56 truncate px-4 py-3 text-muted"
                  >
                    {answerText(answers.get(q.id)) || "—"}
                  </td>
                ))}

                <td className="whitespace-nowrap px-4 py-3 text-muted">
                  {timeAgo(r.submittedAt)}
                </td>

                <td className="px-4 py-3 text-right">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Delete response"
                    className={cn(
                      "opacity-0 transition group-hover:opacity-100",
                      "focus-visible:opacity-100",
                    )}
                    onClick={(e) => {
                      e.stopPropagation();
                      onDelete(r);
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-red-500" />
                  </Button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

type ResponseDetailProps = {
  response: FormResponse;
  questions: Question[];
};

/** Every question in form order, including the ones left blank. */
function ResponseDetail({
  response,
  questions,
}: Readonly<ResponseDetailProps>) {
  const answers = byId(response);

  return (
    <div className="space-y-5">
      {response.email && (
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">
            Email
          </p>
          <p className="mt-1 text-sm text-fg">{response.email}</p>
        </div>
      )}

      {questions.map((q) => {
        const text = answerText(answers.get(q.id));
        return (
          <div key={q.id}>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">
              {q.label}
            </p>
            <p
              className={cn(
                "mt-1 whitespace-pre-wrap text-sm",
                text ? "text-fg" : "italic text-muted",
              )}
            >
              {text || "No answer"}
            </p>
          </div>
        );
      })}
    </div>
  );
}
