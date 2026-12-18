import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { toast } from "sonner";
import {
  BarChart3,
  CheckCircle2,
  Clock,
  Eye,
  Inbox,
  Target,
  Activity,
  CalendarDays,
  Filter,
} from "lucide-react";
import type { FormAnalytics } from "../types/analytics";
import type { FormDetail } from "../types/form";
import { formApi } from "../services/formApi";
import { analyticsApi } from "../services/analyticsApi";
import { getErrorMessage } from "../lib/errors";
import { formatDuration } from "../lib/utils";
import { FormPageHeader } from "../components/forms/FormPageHeader";
import { StatCard } from "../components/ui/Card";
import { EmptyState, PageLoader } from "../components/ui/Feedback";
import { ChartCard } from "../components/analytics/ChartCard";
import {
  ResponseTimeline,
  TimelineLegend,
  WeekdayChart,
} from "../components/analytics/Charts";
import { Funnel } from "../components/analytics/Funnel";
import { QuestionChart } from "../components/analytics/QuestionChart";

export default function Analytics() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [form, setForm] = useState<FormDetail | null>(null);
  const [data, setData] = useState<FormAnalytics | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    let live = true;

    // The header needs the form, the body needs the numbers: one wait, not two.
    Promise.all([formApi.get(id), analyticsApi.get(id)])
      .then(([loadedForm, loadedAnalytics]) => {
        if (!live) return;
        setForm(loadedForm);
        setData(loadedAnalytics);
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

  if (loading) return <PageLoader label="Loading analytics…" />;
  if (!form || !data) return null;

  const { stats } = data;

  return (
    <div>
      <FormPageHeader form={form} />

      <div className="mx-auto max-w-7xl px-4 py-8 lg:px-8">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <StatCard
            icon={Inbox}
            label="Responses"
            value={stats.totalResponses}
          />
          <StatCard
            icon={Eye}
            label="Views"
            value={stats.views.toLocaleString()}
            accent="green"
          />
          <StatCard
            icon={Target}
            label="Conversion"
            value={`${stats.conversionRate}%`}
            sublabel="of views submitted"
            accent="amber"
          />
          <StatCard
            icon={CheckCircle2}
            label="Completion"
            value={`${stats.completionRate}%`}
            sublabel="of questions answered"
            accent="pink"
          />
          <StatCard
            icon={Clock}
            label="Avg. time"
            value={formatDuration(stats.avgCompletionTime)}
          />
        </div>

        {stats.totalResponses === 0 ? (
          <EmptyState
            className="mt-6"
            icon={BarChart3}
            title="Nothing to chart yet"
            description="Once people start responding, trends and per-question insights appear here."
          />
        ) : (
          <>
            <ChartCard
              title="Responses"
              description="Daily submissions and cumulative growth"
              icon={Activity}
              right={<TimelineLegend />}
              className="mt-6"
            >
              <ResponseTimeline data={data.timeline} />
            </ChartCard>
            <div className="mt-6 grid gap-4 lg:grid-cols-3">
              <ChartCard
                title="Conversion Funnel"
                description="From a view to a completed submission"
                icon={Filter}
                bodyClassName="h-56"
              >
                <Funnel
                  views={stats.views}
                  responses={stats.totalResponses}
                  completed={stats.completed}
                />
              </ChartCard>
              <ChartCard
                title="Busiest days"
                description="All submissions by weekday"
                icon={CalendarDays}
                className="lg:col-span-2"
                bodyClassName="h-56"
              >
                <WeekdayChart data={data.weekday} />
              </ChartCard>
            </div>

            <h2 className="mt-8 flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-muted">
              <span>Question breakdown</span>
              <span className="rounded-md bg-surface-2 px-1.5 py-0.5 text-xs text-muted">
                {data.questions.length}
              </span>
            </h2>
            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              {data.questions.map((question) => (
                <QuestionChart key={question.id} question={question} />
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
