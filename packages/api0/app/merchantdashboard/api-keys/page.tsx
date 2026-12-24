import { ApiKeysManager } from '@/components/merchant-dashboard/api-keys-manager'
import { getApiKeysData } from '@/lib/merchant/data'

export const dynamic = 'force-dynamic'

export default async function ApiKeysPage() {
  const data = await getApiKeysData()
  return <ApiKeysManager testKeys={data.testKeys} liveKeys={data.liveKeys} verified={data.verified} />
}
