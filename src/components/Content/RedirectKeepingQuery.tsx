import React from "react";
import { Navigate, useLocation } from "react-router-dom";

/**
 * Sends an old address on to a page's new one, keeping what follows the path, so a saved or shared
 * link still opens the same view: /rankings?tab=goals becomes /dashboard?tab=goals.
 */
export default function RedirectKeepingQuery({ to }: { to: string }) {
    const { search, hash } = useLocation();
    return <Navigate to={{ pathname: to, search, hash }} replace />;
}
