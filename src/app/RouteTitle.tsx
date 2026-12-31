import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { pageTitleFor } from "./pageTitles";

export default function RouteTitle() {
  const { pathname } = useLocation();

  useEffect(() => {
    document.title = pageTitleFor(pathname);
  }, [pathname]);

  return null;
}
