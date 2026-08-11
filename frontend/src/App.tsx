import { useEffect, lazy, Suspense } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import Index from "./pages/Index.tsx";
import { AppLayout } from "@/components/AppLayout";
import { AuthGuard } from "@/components/AuthGuard";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { PushBridge } from "@/components/PushBridge";
import { Wordmark } from "@/components/Brand";

// Code-split every route so the initial download is small; each page's chunk is
// fetched on demand. Index stays eager since it's the entry/splash screen.
const NotFound = lazy(() => import("./pages/NotFound.tsx"));
const Browse = lazy(() => import("./pages/Browse"));
const MyTasks = lazy(() => import("./pages/MyTasks"));
const PostTask = lazy(() => import("./pages/PostTask"));
const TaskDetail = lazy(() => import("./pages/TaskDetail"));
const Chats = lazy(() => import("./pages/Chats"));
const ChatRoom = lazy(() => import("./pages/ChatRoom"));
const Profile = lazy(() => import("./pages/Profile"));
const MyBids = lazy(() => import("./pages/MyBids"));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

// Lightweight branded fallback shown while a route chunk loads.
const RouteFallback = () => (
  <div className="flex min-h-dvh items-center justify-center">
    <div className="flex flex-col items-center gap-3">
      <Wordmark className="text-2xl animate-pulse" />
      <span className="h-5 w-5 animate-spin rounded-full border-2 border-primary/30 border-t-primary" />
    </div>
  </div>
);

// Hardware back button: navigate within the app history instead of closing it;
// only exit when there's nothing to go back to (i.e. at the root screen).
const BackButtonHandler = () => {
  useEffect(() => {
    let remove: (() => void) | undefined;
    import("@capacitor/app").then(({ App }) => {
      App.addListener("backButton", ({ canGoBack }) => {
        if (canGoBack) window.history.back();
        else App.exitApp();
      }).then((h) => { remove = () => h.remove(); });
    }).catch(() => {}); // no-op on web
    return () => remove?.();
  }, []);
  return null;
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <ErrorBoundary>
        <BrowserRouter>
          <PushBridge />
          <BackButtonHandler />
          <Suspense fallback={<RouteFallback />}>
            <Routes>
              <Route path="/" element={<Index />} />
              <Route element={<AppLayout />}>
                <Route path="/browse" element={<Browse />} />
                <Route path="/my-tasks" element={<MyTasks />} />
                <Route path="/my-bids" element={<MyBids />} />
                <Route path="/post-task" element={<PostTask />} />
                <Route path="/task/:id" element={<TaskDetail />} />
                <Route path="/chats" element={<Chats />} />
                <Route path="/profile" element={<Profile />} />
              </Route>
              <Route path="/chat/:id" element={<AuthGuard><ChatRoom /></AuthGuard>} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </ErrorBoundary>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
