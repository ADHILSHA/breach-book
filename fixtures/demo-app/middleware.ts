import { NextResponse, type NextRequest } from "next/server";

// PLANTED: open-cors. Whatever origin asks is echoed back, together with
// Allow-Credentials, so any website can make signed-in requests to this API
// in a visitor's browser and read the answers.
export function middleware(request: NextRequest) {
  const response = NextResponse.next();
  const origin = request.headers.get("origin");
  if (origin) {
    response.headers.set("Access-Control-Allow-Origin", origin);
    response.headers.set("Access-Control-Allow-Credentials", "true");
  }
  return response;
}

export const config = { matcher: "/api/:path*" };
