import { useEffect } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import Index from "./pages/Index.tsx";
import NotFound from "./pages/NotFound.tsx";
import { AppLayout } from "@/components/AppLayout";
import { AuthGuard } from "@/components/AuthGuard";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { PushBridge } from "@/components/PushBridge";
import Browse from "./pages/Browse";
import MyTasks from "./pages/MyTasks";
import PostTask from "./pages/PostTask";
import TaskDetail from "./pages/TaskDetail";
import Chats from "./pages/Chats";
import ChatRoom from "./pages/ChatRoom";
import Profile from "./pages/Profile";
import MyBids from "./pages/MyBids";

const queryClient = new QueryClient();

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
        </BrowserRouter>
      </ErrorBoundary>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
