import type { Figure } from '../../domain/content'
import type { ParsedEmbed } from '../../domain/embeds'
import { ApertureDof } from './ApertureDof'
import { ApertureOpenings } from './ApertureOpenings'
import { FocalLengthView } from './FocalLengthView'
import { DistanceAndBlur } from './DistanceAndBlur'
import { LightDirection } from './LightDirection'
import { HistogramReading } from './HistogramReading'
import { StopsLadder } from './StopsLadder'
import { MeteringPatterns } from './MeteringPatterns'
import { ModeDial } from './ModeDial'
import { TapToFocus } from './TapToFocus'
import { CompositionGrid } from './CompositionGrid'
import { ExposureTriangle } from './ExposureTriangle'
import { ShutterSpeed } from './ShutterSpeed'

/** Renders a registered, already-validated embed; the switch is exhaustive, so a new registry name will not compile until it is added here. `figures` are the lesson's, for demos that show one. */
export function EmbedView({ embed, figures }: { embed: ParsedEmbed; figures: Figure[] }) {
  switch (embed.name) {
    case 'aperture-dof':
      return <ApertureDof start={embed.params.start} />
    case 'aperture-openings':
      return <ApertureOpenings />
    case 'focal-length-view':
      return <FocalLengthView />
    case 'distance-and-blur':
      return <DistanceAndBlur />
    case 'light-direction':
      return <LightDirection />
    case 'histogram-reading':
      return <HistogramReading shape={embed.params.shape} />
    case 'stops-ladder':
      return <StopsLadder />
    case 'metering-patterns':
      return <MeteringPatterns />
    case 'mode-dial':
      return <ModeDial />
    case 'tap-to-focus':
      return <TapToFocus />
    case 'shutter-speed':
      return <ShutterSpeed start={embed.params.start} />
    case 'exposure-triangle':
      return <ExposureTriangle balance={embed.params.balance} />
    case 'composition-grid': {
      // The image is shown only after it matches a figure's src exactly, and only with alt text.
      const figure = figures.find((f) => f.src === embed.params.image)
      return figure?.alt?.trim() ? <CompositionGrid figure={figure} alt={figure.alt} start={embed.params.start} /> : null
    }
  }
}
