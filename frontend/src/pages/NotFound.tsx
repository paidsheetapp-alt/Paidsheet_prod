import { Link, useLocation } from "react-router-dom";
import { useEffect } from "react";
import { Wordmark } from "@/components/Brand";
import { Button } from "@/components/ui/button";
import { Home } from "lucide-react";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-background px-6 text-center">
      <Wordmark className="mb-8 text-3xl" />
      <p className="font-display text-6xl font-bold text-gradient-gold">404</p>
      <p className="mt-3 text-lg font-semibold">Page not found</p>
      <p className="mt-1 max-w-xs text-sm text-muted-foreground">
        The page you're looking for doesn't exist or may have moved.
      </p>
      <Link to="/" className="mt-8">
        <Button className="h-11 rounded-xl bg-gradient-gold px-6 text-primary-foreground shadow-gold">
          <Home className="h-4 w-4" /> Back to home
        </Button>
      </Link>
    </div>
  );
};

export default NotFound;
