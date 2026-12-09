import { useState } from "react";
import AuthLayout from "../components/auth/AuthLayout";
import { Lock, Mail, User } from "lucide-react";
import { Field, Input } from "../components/ui/Input";
import { Button } from "../components/ui/Button";
import { Link, useNavigate } from "react-router";
import { useAuth } from "../context/auth";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { getErrorMessage } from "../lib/errors";
import { registerSchema, type RegisterInput } from "../types/auth";

const Register = () => {
  const { register: signup } = useAuth();
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterInput>({ resolver: zodResolver(registerSchema) });

  const onSubmit = async (values: RegisterInput) => {
    setSubmitting(true);
    try {
      const user = await signup(values);
      toast.success(
        `Welcome to Timely Forms AI, ${user.name.split(" ")[0]}! 🎉`,
      );
      await navigate("/dashboard", { replace: true });
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout>
      <h2 className="text-2xl font-bold tracking-tight text-fg">
        Create your account
      </h2>
      <p className="mt-1.5 text-sm text-muted">
        Start building forms for free. No credit card.
      </p>

      {/* noValidate: the schema is the only validator. Without it the browser's
          own check on type="email" cancels submit before RHF ever runs. */}
      <form
        noValidate
        onSubmit={handleSubmit(onSubmit)}
        className="mt-7 space-y-4"
      >
        <Field label="Full name" error={errors.name?.message}>
          <div className="relative">
            <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <Input
              placeholder="Jane Cooper"
              className="pl-10"
              invalid={!!errors.name}
              {...register("name")}
            />
          </div>
        </Field>

        <Field label="Email" error={errors.email?.message}>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <Input
              type="email"
              placeholder="you@company.com"
              className="pl-10"
              invalid={!!errors.email}
              {...register("email")}
            />
          </div>
        </Field>

        <Field
          label="Password"
          error={errors.password?.message}
          hint="At least 8 characters"
        >
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <Input
              type="password"
              placeholder="••••••••"
              className="pl-10"
              invalid={!!errors.password}
              {...register("password")}
            />
          </div>
        </Field>

        <Button type="submit" size="lg" className="w-full" loading={submitting}>
          Create account
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-muted">
        Already have an account?{" "}
        <Link
          to="/login"
          className="font-semibold text-brand-600 hover:underline"
        >
          Log in
        </Link>
      </p>
    </AuthLayout>
  );
};

export default Register;
