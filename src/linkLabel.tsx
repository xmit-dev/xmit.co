import type { ComponentChildren } from "preact";

export function LinkLabel({
  before,
  after,
  children,
}: {
  before?: string;
  after?: string;
  children: ComponentChildren;
}) {
  return (
    <>
      {before && <span aria-hidden="true">{before} </span>}
      <span class="link-label">{children}</span>
      {after && <span aria-hidden="true"> {after}</span>}
    </>
  );
}
