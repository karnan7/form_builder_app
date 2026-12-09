import FormsBrowser from "../components/forms/FormsBrowser";
import { useNavigate } from "react-router";
import { Button } from "../components/ui/Button";
import { Plus } from "lucide-react";

const MyForms = () => {
  const navigate = useNavigate();
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 lg:px-8">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-fg">
            My Forms
          </h1>
          <p className="mt-1.5 text-sm text-muted">
            Browse and manage everything you've created.
          </p>
        </div>
        <Button variant="outline" onClick={() => void navigate("/builder/new")}>
          <Plus className="h-4 w-4" /> New form
        </Button>
      </div>
      <div className="mt-6">
        <FormsBrowser title="" />
      </div>
    </div>
  );
};

export default MyForms;
