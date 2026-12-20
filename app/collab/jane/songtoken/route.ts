// Jane's stage → token for her own song folder in the cloud (behind JANE_STAGE_PASSWORD via proxy.ts)
import { songToken } from "@/lib/songtoken";
export const dynamic = "force-dynamic";
export async function GET() { return songToken("jane"); }
