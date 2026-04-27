import { Sidebar, SidebarContent, getSidebarData } from "./_components/Sidebar";
import { CommandPalette } from "./_components/CommandPalette";
import { MobileNavBar } from "./_components/MobileNavBar";

export default async function VaultLayout({ children }: { children: React.ReactNode }) {
  const data = await getSidebarData();
  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <MobileNavBar>
        <SidebarContent byArea={data.byArea} />
      </MobileNavBar>
      <Sidebar data={data} />
      <main className="flex-1 px-4 py-6 md:px-8 md:py-10 lg:px-16">{children}</main>
      <CommandPalette />
    </div>
  );
}
