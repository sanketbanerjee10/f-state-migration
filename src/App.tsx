import { lazy, Suspense, useLayoutEffect } from 'react';
import { Route, Switch, useLocation } from 'wouter';
import { PageLoader } from './components/PageLoader';
import { ReturningUserModal } from './components/ReturningUserModal';
import { Toaster } from './components/ui/sonner';

const LeadershipLogin = lazy(() =>
  import('./pages/LeadershipLogin').then((module) => ({ default: module.LeadershipLogin })),
);
const LeadershipDashboard = lazy(() =>
  import('./pages/LeadershipDashboard').then((module) => ({ default: module.LeadershipDashboard })),
);
const LeadershipSettings = lazy(() =>
  import('./pages/LeadershipSettings').then((module) => ({ default: module.LeadershipSettings })),
);
const InteractiveMapPage = lazy(() =>
  import('./pages/InteractiveMapPage').then((module) => ({ default: module.InteractiveMapPage })),
);
const MapPlannerPage = lazy(() =>
  import('./pages/MapPlannerPage').then((module) => ({ default: module.MapPlannerPage })),
);
const SignatureCreationPage = lazy(() =>
  import('./pages/SignatureCreationPage').then((module) => ({ default: module.SignatureCreationPage })),
);
const CapitalWarMapPage = lazy(() =>
  import('./pages/CapitalWarMapPage').then((module) => ({ default: module.CapitalWarMapPage })),
);
const VolcanoWarMapPage = lazy(() =>
  import('./pages/VolcanoWarMapPage').then((module) => ({ default: module.VolcanoWarMapPage })),
);
const CanyonClashMapPage = lazy(() =>
  import('./pages/CanyonClashMapPage').then((module) => ({ default: module.CanyonClashMapPage })),
);
const SharedPersonalMapPage = lazy(() =>
  import('./pages/SharedPersonalMapPage').then((module) => ({ default: module.SharedPersonalMapPage })),
);
const ApplicationWizard = lazy(() =>
  import('./pages/application/ApplicationWizard').then((module) => ({ default: module.ApplicationWizard })),
);
const SubmittedApplicationPage = lazy(() =>
  import('./pages/application/SubmittedApplicationPage').then((module) => ({ default: module.SubmittedApplicationPage })),
);
const ApplicationTracker = lazy(() =>
  import('./pages/ApplicationTracker').then((module) => ({ default: module.ApplicationTracker })),
);
const About565 = lazy(() =>
  import('./pages/About565').then((module) => ({ default: module.About565 })),
);
const GamePage = lazy(() =>
  import('./pages/game/GamePage').then((module) => ({ default: module.GamePage })),
);
const ThreeStressTestPage = import.meta.env.DEV
  ? lazy(() =>
      import('./pages/game/ThreeStressTestPage').then((module) => ({
        default: module.ThreeStressTestPage,
      })),
    )
  : null;
const WelcomePage = lazy(() =>
  import('./pages/WelcomePage').then((module) => ({ default: module.WelcomePage })),
);
const NotFound = lazy(() =>
  import('./pages/NotFound').then((module) => ({ default: module.NotFound })),
);

function App() {
  const [location] = useLocation();

  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [location]);

  return (
    <>
      {(location === '/apply' || location.startsWith('/apply/')) && <ReturningUserModal />}
      <Toaster position="top-right" />
      <Suspense
        fallback={<PageLoader />}
      >
        <Switch>
          {/* About 565 public route */}
          <Route path="/about" component={About565} />
          <Route path="/about-565" component={About565} />
          <Route path="/map" component={MapPlannerPage} />
          <Route path="/signature-creation" component={SignatureCreationPage} />
          <Route path="/map/city/editor" component={InteractiveMapPage} />
          <Route path="/map/capital-war/editor" component={CapitalWarMapPage} />
          <Route path="/map/volcano-war/editor" component={VolcanoWarMapPage} />
          <Route path="/map/canyon-clash/editor" component={CanyonClashMapPage} />
          <Route path="/map/city/share/:token" component={SharedPersonalMapPage} />

          {/* Isolated 565 Zombie Survival entry point */}
          {ThreeStressTestPage && (
            <Route path="/game/3d-stress-test" component={ThreeStressTestPage} />
          )}
          <Route path="/game" component={GamePage} />

          {/* Public Application Tracker routes */}
          <Route path="/track/:id" component={ApplicationTracker} />
          <Route path="/track" component={ApplicationTracker} />
          <Route path="/status/:id" component={ApplicationTracker} />
          <Route path="/status" component={ApplicationTracker} />
          <Route path="/application-submitted/:id" component={SubmittedApplicationPage} />

          {/* Leadership access routes */}
          <Route path="/leadership" component={LeadershipLogin} />
          <Route path="/leadership/dashboard" component={LeadershipDashboard} />
          <Route path="/leadership/settings" component={LeadershipSettings} />
          <Route path="/leadership/alliances" component={LeadershipSettings} />
          <Route path="/leadership/thresholds" component={LeadershipSettings} />
          <Route path="/admin/access" component={LeadershipLogin} />
          <Route path="/admin/dashboard" component={LeadershipDashboard} />
          <Route path="/admin/settings" component={LeadershipSettings} />
          <Route path="/admin" component={LeadershipLogin} />

          {/* Multi-step Application Wizard routes */}
          <Route path="/" component={WelcomePage} />
          <Route path="/apply" component={ApplicationWizard} />
          <Route path="/apply/:step*" component={ApplicationWizard} />

          {/* 404 fallback */}
          <Route component={NotFound} />
        </Switch>
      </Suspense>
    </>
  );
}

export default App;
