import Link from "next/link";
import { CheckCircle2, Circle } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";

type ChecklistItem = {
  id: string;
  label: string;
  href: string;
  done: boolean;
};

export function GettingStartedChecklist({ items }: { items: ChecklistItem[] }) {
  const completed = items.filter((item) => item.done).length;
  const progress = items.length === 0 ? 0 : Math.round((completed / items.length) * 100);

  if (items.length > 0 && completed === items.length) {
    return null;
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Getting started</CardTitle>
        <CardDescription>
          Complete these steps to set up your workspace. {completed}/{items.length} done.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <Progress value={progress} />
        <ul className="space-y-2">
          {items.map((item) => (
            <li key={item.id}>
              <Link
                href={item.href}
                className="flex items-center gap-3 rounded-lg px-2 py-2 text-sm transition-colors hover:bg-slate-50"
              >
                {item.done ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                ) : (
                  <Circle className="h-4 w-4 text-slate-300" />
                )}
                <span className={item.done ? "text-slate-500 line-through" : "text-slate-800"}>
                  {item.label}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
