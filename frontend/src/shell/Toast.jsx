export default function Toast({ msg }) {
  if (!msg) return null;
  return (
              <div
          role="status"
          className="menu"
          style={{ position: "fixed", left: "50%", bottom: "24px", transform: "translateX(-50%)", zIndex: "120", display: "flex", alignItems: "center", gap: "10px", padding: "10px 14px 10px 12px", borderRadius: "10px", background: "#1e1816", border: "1px solid #46372f", boxShadow: "0 12px 40px rgba(0,0,0,.6)", fontSize: "13px" }}
        >
          <span style={{ color: "#36C98F", display: "flex" }}>
            <svg
              className="i"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <use href="#i-check-circle" />
            </svg>
          </span>
          <span>{msg}</span>
        </div>
      
  );
}
