import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function FeaturePlaceholder({
  title,
  description,
  upcoming,
}: {
  title: string;
  description: string;
  upcoming: string[];
}) {
  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{title}</h1>
          <Badge variant="secondary">Foundation ready</Badge>
        </div>
        <p className="mt-1 max-w-2xl text-sm text-slate-500">{description}</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Coming next</CardTitle>
          <CardDescription>
            This route is wired into navigation and tenant isolation. Feature UI is intentionally
            incomplete — actions stay disabled until implemented.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <ul className="list-disc space-y-1 pl-5 text-sm text-slate-600">
            {upcoming.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <Button disabled>Create {title.toLowerCase()} (coming soon)</Button>
        </CardContent>
      </Card>
    </div>
  );
}
