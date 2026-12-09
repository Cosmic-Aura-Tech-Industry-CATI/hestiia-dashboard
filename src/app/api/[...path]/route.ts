import { NextRequest, NextResponse } from "next/server";

const PROD_BACKEND = "https://api.hestiiarestaurant.com";
const LOCAL_BACKEND = "http://localhost:5000";

function getBackendCandidates(): string[] {
  const envUrl = process.env.BACKEND_URL?.trim().replace(/\/$/, "");
  if (envUrl) return [envUrl];

  if (process.env.NODE_ENV === "production") {
    return [PROD_BACKEND, LOCAL_BACKEND];
  }
  return [LOCAL_BACKEND];
}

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

    const candidates = getBackendCandidates();
    let response: Response | null = null;
    let lastError: unknown = null;

    for (let i = 0; i < candidates.length; i++) {
      const base = candidates[i];
      const targetUrl = `${base}/api/${versionedPath}${searchParams}`;
      const isLast = i === candidates.length - 1;

      try {
        const res = await fetch(targetUrl, {
          method: req.method,
          headers,
          body,
          cache: "no-store",
          signal: AbortSignal.timeout(15000),
          redirect: "manual",
        });

        // If primary production origin returns 502/503/504 and a local fallback exists, try fallback
        if (!isLast && (res.status === 502 || res.status === 503 || res.status === 504)) {
          continue;
        }

        response = res;
        break;
      } catch (err) {
        lastError = err;
        if (isLast) throw err;
      }
    }

    if (!response) {
      throw lastError || new Error("No backend response received");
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
    const detail = error?.cause?.code || error?.message || "Backend service unreachable";
    return NextResponse.json(
      {
        success: false,
        message: `Backend proxy error (${detail}). Please ensure hestiia-backend is running.`,
      },
      { status: 502 },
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
