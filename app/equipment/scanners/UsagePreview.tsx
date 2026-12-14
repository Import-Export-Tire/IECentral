import type { ScannerUsageAction, UsageScene } from "@/lib/scanners/usage";

function Halo({ on }: { on: boolean }) {
  return on ? <span className="usage-halo" aria-hidden="true" /> : null;
}

function Pill({
  children,
  tone,
  on,
}: {
  children: string;
  tone?: "blue" | "red";
  on?: boolean;
}) {
  return (
    <div className="usage-rel">
      <Halo on={Boolean(on)} />
      <span className={`usage-pill${tone === "blue" ? " usage-pill-blue" : tone === "red" ? " usage-pill-red" : ""}`}>
        {children}
      </span>
    </div>
  );
}

export function UsagePreview({
  scene,
  action,
  large,
}: {
  scene: UsageScene;
  action?: ScannerUsageAction;
  large?: boolean;
}) {
  const is = (value: ScannerUsageAction) => action === value;
  return (
    <div className={`usage-shot${large ? " is-large" : ""}`} data-scene={scene} data-action={action}>
      {scene === "login" ? (
        <div className="usage-login">
          <div className="usage-login-card">
            <div className="usage-login-title">Sign in</div>
            <div className="usage-fake-field" />
            <div className="usage-fake-field" />
            <Pill tone="blue" on>Sign in</Pill>
          </div>
        </div>
      ) : scene === "nav" ? (
        <div className="usage-nav">
          <aside>
            <span>Dashboard</span>
            <span>Equipment</span>
            <div className="usage-rel">
              <Halo on />
              <strong>Scanner Fleet</strong>
            </div>
            <span>Locations</span>
          </aside>
          <main>
            <b>Scanner Fleet</b>
            <i />
            <i />
          </main>
        </div>
      ) : scene === "add" || scene === "usage" ? (
        <div className="usage-board">
          <header>
            <b>Scanner Fleet</b>
            <div className="usage-head-btns">
              <Pill on={scene === "usage" || is("usage_open")}>Usage</Pill>
              <Pill tone="blue" on={scene === "add" || is("add_scanner_open")}>Add Scanner</Pill>
            </div>
          </header>
          <div className="usage-fake-table" />
        </div>
      ) : scene === "add_modal" ? (
        <div className="usage-modal-scene">
          <div className="usage-modal">
            <b>Add Scanner</b>
            <div className="usage-fake-field" />
            <div className="usage-fake-field" />
            <div className="usage-head-btns">
              <Pill tone="blue" on={!is("add_scanner_cancel")}>Add</Pill>
              <Pill on={is("add_scanner_cancel")}>Cancel</Pill>
            </div>
          </div>
        </div>
      ) : scene === "filters" ? (
        <div className="usage-board">
          <div className="usage-toolbar">
            <span className="usage-select">W08 · Latrobe</span>
            <span className="usage-search">Search</span>
            <div className="usage-segs">
              <div className="usage-rel">
                <Halo on={!action || is("filter_all")} />
                <em>All</em>
              </div>
              <div className="usage-rel">
                <Halo on={is("filter_unassigned")} />
                <span>Unassigned</span>
              </div>
              <div className="usage-rel">
                <Halo on={is("filter_assigned")} />
                <span>Assigned</span>
              </div>
            </div>
          </div>
          <div className="usage-fake-table" />
        </div>
      ) : scene === "row" ? (
        <div className="usage-board">
          <div className="usage-table">
            <div>W08-001 · — · Unassigned</div>
            <div className="usage-rel">
              <Halo on />
              <strong>W08-004 · Chris Hale · Assigned</strong>
            </div>
            <div>W08-901 · — · Unassigned</div>
          </div>
        </div>
      ) : is("history_done") ? (
        <div className="usage-modal-scene">
          <div className="usage-modal">
            <header>
              <b>W08-004</b>
              <Pill on>Done</Pill>
            </header>
            <div className="usage-fake-table" />
            <div className="usage-fake-table" />
          </div>
        </div>
      ) : is("delete_confirm") || is("delete_cancel") ? (
        <div className="usage-modal-scene">
          <div className="usage-modal">
            <b>Delete scanner</b>
            <p className="usage-hint-foot" style={{ margin: ".35rem 0 .7rem" }}>Remove W08-004 from the board?</p>
            <div className="usage-head-btns">
              <Pill tone="red" on={is("delete_confirm")}>Delete</Pill>
              <Pill on={is("delete_cancel")}>Cancel</Pill>
            </div>
          </div>
        </div>
      ) : scene === "history" || scene === "delete" || scene === "assign" || scene === "pin" ? (
        <div className="usage-detail">
          <header>
            <b>W08-004</b>
            <div className="usage-head-btns">
              <Pill on={scene === "history" || is("history")}>History</Pill>
              <Pill tone="red" on={scene === "delete" || is("delete_open") || is("delete_confirm") || is("delete_fail")}>Delete</Pill>
            </div>
          </header>
          <div className="usage-assign-row">
            <span className="usage-fake-field" />
            <Pill tone="blue" on={scene === "assign" || is("assign") || is("assign_fail") || is("unassign") || is("unassign_fail")}>
              {is("unassign") || is("unassign_fail") ? "Unassign" : "Assign"}
            </Pill>
          </div>
          <div className="usage-rel usage-pin-line">
            <Halo on={is("pin_fold") || (!action && scene === "pin")} />
            <span>PIN ▾</span>
            {scene === "pin" || is("set_pin") || is("set_pin_fail") ? (
              <Pill tone="blue" on={is("set_pin") || is("set_pin_fail") || (!action && scene === "pin")}>Set PIN</Pill>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
