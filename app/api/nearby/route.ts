export async function POST(req: Request) {
  try {
    const { latitude, longitude } = await req.json();
    if (
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      Math.abs(latitude) > 90 ||
      Math.abs(longitude) > 180
    )
      return new Response(null, { status: 400 });
    const query =
      '[out:json][timeout:10];nwr["amenity"="pharmacy"](around:5000,' +
      latitude +
      "," +
      longitude +
      ");out center tags 12;";
    const result = await fetch("https://overpass-api.de/api/interpreter", {
      method: "POST",
      body: new URLSearchParams({ data: query }),
      signal: AbortSignal.timeout(12000),
    });
    if (!result.ok) throw Error();
    const data = await result.json();
    return Response.json({
      places: data.elements.map((p) => ({
        name: p.tags?.name || "Pharmacy",
        phone: p.tags?.phone || p.tags?.["contact:phone"] || null,
        latitude: p.lat || p.center?.lat,
        longitude: p.lon || p.center?.lon,
      })),
      notice: "Listings do not confirm cold storage or stock. Call to check.",
    });
  } catch {
    return Response.json(
      { error: "Nearby search unavailable. Use your map app." },
      { status: 503 },
    );
  }
}
