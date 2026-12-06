import { createContext, useContext } from "react";

/**
 * How a Merge Request reference is worded on a screen: by its Repository's
 * Title when the lead gave one ("Atlas API !318"), and as GitLab writes it
 * otherwise. Outside `ShownReferences` a reference is shown as it is.
 */
export const ShownReferenceContext = createContext<
  (reference: string) => string
>((reference) => reference);

/** Words a Merge Request reference the way a screen shows it. */
export const useShownReference = () => useContext(ShownReferenceContext);
