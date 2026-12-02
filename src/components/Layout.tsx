import { NavLink, Outlet } from "react-router-dom";

export function Layout() {
  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark">L</div>
          <div>
            <div className="brand-title">Location Feasibility</div>
            <div className="brand-sub">Pellet & briquette siting · India</div>
          </div>
        </div>
        <nav className="nav">
          <NavLink to="/" end>
            Map
          </NavLink>
          <NavLink to="/analyze">Analyze</NavLink>
          <NavLink to="/suggest">Suggest</NavLink>
        </nav>
      </header>
      <main className="main">
        <Outlet />
      </main>
    </div>
  );
}
