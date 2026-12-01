import { WorkspaceSwitcher } from "@/components/layout/workspace-switcher";
import { UserMenu } from "@/components/layout/user-menu";

type Workspace = {
  id: string;
  name: string;
  slug: string;
  role: string;
};

export function Topbar({
  user,
  workspaces,
  activeOrganizationId,
}: {
  user: {
    name: string;
    email: string;
    image?: string | null;
    platformRole?: string;
  };
  workspaces: Workspace[];
  activeOrganizationId: string;
}) {
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-slate-200/80 bg-white/90 px-4 backdrop-blur lg:px-6">
      <div className="flex items-center gap-3 pl-12 lg:pl-0">
        <WorkspaceSwitcher
          workspaces={workspaces}
          activeOrganizationId={activeOrganizationId}
        />
      </div>
      <UserMenu
        name={user.name}
        email={user.email}
        image={user.image}
        platformRole={user.platformRole}
      />
    </header>
  );
}
