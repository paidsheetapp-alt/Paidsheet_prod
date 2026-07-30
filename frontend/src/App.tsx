import { lazy, Suspense } from "react";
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

// Landing/onboarding (Index) stays eager for instant cold start; the rest of the
// app is code-split so the initial bundle is small on low-end phones.
const NotFound = lazy(() => import("./pages/NotFound.tsx"));
const Browse = lazy(() => import("./pages/Browse"));
const MyTasks = lazy(() => import("./pages/MyTasks"));
const PostTask = lazy(() => import("./pages/PostTask"));
const TaskDetail = lazy(() => import("./pages/TaskDetail"));
const Chats = lazy(() => import("./pages/Chats"));
const ChatRoom = lazy(() => import("./pages/ChatRoom"));
const Profile = lazy(() => import("./pages/Profile"));
const MyBids = lazy(() => import("./pages/MyBids"));

const queryClient = new QueryClient();

const PageFallback = () => (
  <div className="flex min-h-dvh items-center justify-center text-muted-foreground">Loading…</div>
);

const App = () => {

  return (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <ErrorBoundary>
      <BrowserRouter>
        <PushBridge />
        <Suspense fallback={<PageFallback />}>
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
};

export default App;
