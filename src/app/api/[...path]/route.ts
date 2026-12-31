import { NextRequest, NextResponse } from "next/server";

const DEPLOYED_BACKEND = "https://api.hestiiarestaurant.com";
const backendUrl = (process.env.BACKEND_URL?.trim() || DEPLOYED_BACKEND).replace(/\/$/, "");

async function proxyHandler(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  try {
    const params = await context.params;
    const pathArray = params?.path || [];
    const rawPath = pathArray.join("/");
    const versionedPath =
      rawPath.startsWith("v1/") || rawPath === "v1" ? rawPath : `v1/${rawPath}`;
    const searchParams = req.nextUrl.search;
    const targetUrl = `${backendUrl}/api/${versionedPath}${searchParams}`;

    const headers = new Headers();
    const allowedForwardHeaders = [
      "content-type",
      "accept",
      "authorization",
      "cookie",
      "x-requested-with",
    ];
    for (const key of allowedForwardHeaders) {
      const val = req.headers.get(key);
      if (val) headers.set(key, val);
    }

    let body: ArrayBuffer | undefined;
    if (req.method !== "GET" && req.method !== "HEAD") {
      const buf = await req.arrayBuffer();
      if (buf.byteLength > 0) {
        body = buf;
      }
    }

    const isSseStream = rawPath.endsWith("notifications/stream");

    const response = await fetch(targetUrl, {
      method: req.method,
      headers,
      body,
      cache: "no-store",
      // Do not apply 30s timeout to long-lived SSE notification streams
      signal: isSseStream ? req.signal : AbortSignal.timeout(30000),
      redirect: "manual",
    });

    // Pass Server-Sent Events straight through without buffering into arrayBuffer()
    if (isSseStream && response.ok && response.body) {
      return new NextResponse(response.body, {
        status: response.status,
        headers: {
          "content-type": "text/event-stream; charset=utf-8",
          "cache-control": "no-cache, no-transform",
          connection: "keep-alive",
          "x-accel-buffering": "no",
        },
      });
    }

    const data = await response.arrayBuffer();
    const responseHeaders = new Headers();
    const contentType = response.headers.get("content-type");
    if (contentType) {
      responseHeaders.set("content-type", contentType);
    }

    const setCookies =
      typeof response.headers.getSetCookie === "function"
        ? response.headers.getSetCookie()
        : [];
    for (const cookie of setCookies) {
      const cleanedCookie = cookie.replace(/;\s*Domain=[^;]+/gi, "");
      responseHeaders.append("set-cookie", cleanedCookie);
    }

    return new NextResponse(data, {
      status: response.status,
      headers: responseHeaders,
    });
  } catch (error: any) {
    console.error("API Proxy Error:", error);
    const isTimeout = error?.name === "TimeoutError" || error?.name === "AbortError";
    return NextResponse.json(
      {
        success: false,
        message: isTimeout
          ? "Server is taking longer than expected to respond. Please try again in a few seconds."
          : "Unable to connect to the server right now. Please try again shortly.",
      },
      { status: isTimeout ? 504 : 502 },
    );
  }
}

export {
  proxyHandler as GET,
  proxyHandler as POST,
  proxyHandler as PUT,
  proxyHandler as PATCH,
  proxyHandler as DELETE,
  proxyHandler as OPTIONS,
};
