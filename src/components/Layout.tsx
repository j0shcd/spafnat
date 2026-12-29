import { useLayoutEffect, useRef } from "react";
import { Outlet, useLocation, useNavigationType } from "react-router-dom";
import Header from "./Header";
import Footer from "./Footer";

const Layout = () => {
  const location = useLocation();
  const navigation = useNavigationType();
  const main = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (navigation === "POP" || location.hash) return;
    window.scrollTo({ top: 0, behavior: "instant" });
    main.current?.focus({ preventScroll: true });
  }, [location.pathname, location.hash, navigation]);

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Header />
      <main ref={main} tabIndex={-1} key={location.pathname} className="flex-1 animate-fade-in-up">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
};

export default Layout;