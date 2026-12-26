import { lazy, Suspense } from 'react';
import { Link, Route, Routes } from 'react-router';
import { Logo } from './brand/Logo.tsx';

// Loaded when first opened, so a student's phone never downloads the staff panel.
const HomeScreen = lazy(() => import('./screens/home/HomeScreen.tsx').then((m) => ({ default: m.HomeScreen })));
const KioskScreen = lazy(() => import('./screens/kiosk/KioskScreen.tsx').then((m) => ({ default: m.KioskScreen })));
const StudentScreen = lazy(() => import('./screens/student/StudentScreen.tsx').then((m) => ({ default: m.StudentScreen })));
const DisplayScreen = lazy(() => import('./screens/display/DisplayScreen.tsx').then((m) => ({ default: m.DisplayScreen })));
const StaffScreen = lazy(() => import('./screens/staff/StaffScreen.tsx').then((m) => ({ default: m.StaffScreen })));

export function App() {
  return (
    <Suspense>
      <Routes>
        <Route path="/" element={<HomeScreen />} />
        <Route path="/kiosk" element={<KioskScreen />} />
        <Route path="/student" element={<StudentScreen />} />
        <Route path="/display/:level" element={<DisplayScreen />} />
        <Route path="/staff/*" element={<StaffScreen />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
}

function NotFound() {
  return (
    <main className="grid min-h-dvh place-content-center gap-4 p-6">
      <Logo className="mb-6 text-[min(1rem,3.5vw)]" />
      <h1 className="text-4xl font-extrabold">There is no page here</h1>
      <Link to="/" className="text-lg text-brand underline underline-offset-4">
        Go to the start page
      </Link>
    </main>
  );
}
