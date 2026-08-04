import { Director } from '@/engine/Director'
import { Stage } from '@/engine/Stage'
import { sceneMetas } from '@/data/copy'
import { scenes } from '@/scenes'

export default function App() {
  return (
    <Director scenes={sceneMetas}>
      {(index) => {
        const Scene = scenes[index]!
        return (
          <Stage>
            <Scene key={sceneMetas[index]!.id} />
          </Stage>
        )
      }}
    </Director>
  )
}
