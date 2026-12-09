import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function AdminAccessCard() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Admin access required</CardTitle>
        <CardDescription>
          You need owner or admin access to view this page. Ask a workspace admin if you need access.
        </CardDescription>
      </CardHeader>
      <CardContent />
    </Card>
  );
}