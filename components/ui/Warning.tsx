import { ReactNode } from "react";
import Callout from "./Callout";

/**
 * Vault warning label. Same red callout as the delete confirm:
 * triangle in a square, light red wash, body copy.
 */
export default function Warning({
  title,
  children,
  actions,
  className = "",
}: {
  title?: string;
  children?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`ui-warning ${className}`.trim()}>
      <Callout tone="danger" title={title}>
        {children}
      </Callout>
      {actions ? <div className="ui-warning-actions">{actions}</div> : null}
    </div>
  );
}
