"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { t, tError } from "@/i18n";

interface LoginFieldDef {
  name: "username" | "password";
  labelKey: string;
  type: "text" | "password";
  autoComplete: string;
}

const loginFields: readonly LoginFieldDef[] = [
  { name: "username", labelKey: "auth.username", type: "text", autoComplete: "username" },
  { name: "password", labelKey: "auth.password", type: "password", autoComplete: "current-password" },
];

class RedirectTarget {
  static read(): string {
    const next = new URLSearchParams(window.location.search).get("next");
    if (next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/login")) {
      return next;
    }
    return "/";
  }
}

export default function LoginPage() {
  const router = useRouter();
  const [values, setValues] = useState({ username: "", password: "" });
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await api.auth.login({ body: { username: values.username.trim(), password: values.password } });
      router.replace(RedirectTarget.read());
    } catch (err) {
      setError(tError({ error: err }));
      setLoading(false);
    }
  }

  let submitText = t("auth.submit");
  if (loading) {
    submitText = t("auth.submitting");
  }

  return (
    <div className="flex flex-1 items-center justify-center bg-muted/30 p-6">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="text-base">{t("auth.title")}</CardTitle>
          <CardDescription>{t("auth.subtitle")}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="space-y-4">
            {error && (
              <div className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
                {error}
              </div>
            )}
            {loginFields.map((field, index) => (
              <div key={field.name} className="space-y-1.5">
                <Label htmlFor={field.name}>{t(field.labelKey)}</Label>
                <Input
                  id={field.name}
                  type={field.type}
                  autoComplete={field.autoComplete}
                  autoFocus={index === 0}
                  required
                  value={values[field.name]}
                  onChange={(event) => {
                    const value = event.target.value;
                    setValues((prev) => {
                      if (field.name === "username") {
                        return { username: value, password: prev.password };
                      }
                      return { username: prev.username, password: value };
                    });
                  }}
                />
              </div>
            ))}
            <Button type="submit" className="w-full" disabled={loading}>
              {submitText}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
