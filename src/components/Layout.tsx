import { ReactNode } from "react";
import { Navigation } from "./Navigation";
import "./studio-legacy.css";
interface LayoutProps {
  children: ReactNode;
}
export function Layout({ children }: LayoutProps) {
  return (
    <div className="studio-legacy">
      <Navigation />
      <main className="studio-legacy-content">{children}</main>
    </div>
  );
}
