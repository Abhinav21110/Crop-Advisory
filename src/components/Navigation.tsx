import { useEffect, useState } from "react";
import { Link, NavLink, useNavigate, useLocation } from "react-router-dom";
import {
  Home,
  Lightbulb,
  TestTube,
  Cloud,
  Bug,
  TrendingUp,
  MessageCircle,
  MessageSquare,
  Menu,
  Leaf,
  Settings,
  LogOut,
  ShoppingBag,
  BookOpen,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/ThemeToggle";
import { LanguageSelector } from "@/components/LanguageSelector";
import { useLanguage } from "@/hooks/useLanguage";
import { useAuth } from "@/contexts/AuthContext";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
const navigation = [
  { name: "dashboard", href: "/dashboard", icon: Home },
  { name: "advisory", href: "/advisory", icon: Lightbulb },
  { name: "soilHealth", href: "/soil", icon: TestTube },
  { name: "weather", href: "/weather", icon: Cloud },
  { name: "pestDetection", href: "/pests", icon: Bug },
  { name: "marketPrices", href: "/market", icon: TrendingUp },
  { name: "marketplace", href: "/marketplace", icon: ShoppingBag },
  { name: "chatbot", href: "/chat", icon: MessageCircle },
  { name: "feedback", href: "/feedback", icon: MessageSquare },
];
export function Navigation() {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  useEffect(() => setOpen(false), [location.pathname]);
  const { t } = useLanguage();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const initials = user?.name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
  const signOut = () => {
    logout();
    navigate("/login");
  };
  return (
    <aside className="studio-legacy-rail">
      <Link to="/" className="studio-legacy-brand">
        <span>
          <Leaf size={21} />
        </span>
        <b>CropCare</b>
      </Link>
      <p className="studio-legacy-caption">Advisory tools</p>
      <Button
        className="studio-mobile-toggle"
        variant="outline"
        aria-expanded={open}
        aria-controls="studio-tools-nav"
        onClick={() => setOpen(!open)}
      >
        <Menu size={18} />
        {open ? "Close menu" : "Open menu"}
      </Button>
      <nav
        id="studio-tools-nav"
        className={`studio-legacy-nav ${open ? "is-open" : ""}`}
        aria-label="Main navigation"
      >
        {navigation.map(({ name, href, icon: Icon }) => (
          <NavLink
            key={name}
            to={href}
            onClick={() => setOpen(false)}
            className={({ isActive }) =>
              `studio-legacy-link${isActive ? " active" : ""}`
            }
          >
            <Icon size={18} />
            <span>{t(name)}</span>
          </NavLink>
        ))}
        <Link to="/" className="studio-legacy-link">
          <BookOpen size={18} />
          <span>Field journal</span>
        </Link>
        <div className="studio-legacy-controls">
          <span>{t("language")}:</span>
          <LanguageSelector />
          <ThemeToggle />
        </div>
        {user && (
          <div className="studio-legacy-account">
            <div className="studio-legacy-user">
              <Avatar>
                <AvatarFallback>{initials}</AvatarFallback>
              </Avatar>
              <span>
                <b>{user.name}</b>
                <small>{user.email}</small>
              </span>
            </div>
            <Link to="/settings" className="studio-legacy-link">
              <Settings size={18} />
              <span>Account Settings</span>
            </Link>
            <button className="studio-legacy-link" onClick={signOut}>
              <LogOut size={18} />
              <span>Sign Out</span>
            </button>
          </div>
        )}
      </nav>
    </aside>
  );
}
