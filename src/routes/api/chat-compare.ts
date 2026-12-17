import { createFileRoute } from "@tanstack/react-router";
import { handleCompareRequest } from "@/features/agent/compare.server";
import { authorizeRequest } from "@/features/auth/functions/authorize-request.server";
import { playgroundContext } from "@/features/mentor/playground-context";

export const Route = createFileRoute("/api/chat-compare")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const auth = await authorizeRequest(["admin", "collaborator"]);
        if (!auth.ok) return auth.response;
        return handleCompareRequest(request, auth, playgroundContext);
      },
    },
  },
});
