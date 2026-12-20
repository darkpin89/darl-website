// DARL stage → token for its own song folder in the cloud (behind the /stage password via proxy.ts)
import { songToken } from "@/lib/songtoken";
export const dynamic = "force-dynamic";
export async function GET() { return songToken("darl"); }
