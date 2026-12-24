import Sidebar from './Sidebar';
import RightPanel from './RightPanel';
import { MobileTopBar, MobileBottomNav } from './MobileNav';

export default function Layout({ children, wide = false }) {
  return (
    <div className="min-h-screen w-full overflow-x-clip bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <MobileTopBar />
      <div className="max-w-7xl mx-auto flex w-full min-w-0">
        <Sidebar />
        <main
          className={`flex-1 min-w-0 px-2.5 sm:px-5 lg:px-6 py-4 sm:py-5 pb-24 md:pb-8 mx-auto w-full ${
            wide ? 'max-w-5xl' : 'max-w-2xl'
          }`}
        >
          {children}
        </main>
        {!wide && <RightPanel />}
      </div>
      <MobileBottomNav />
    </div>
  );
}
