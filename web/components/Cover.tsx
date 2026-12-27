import { lazy, useEffect, useState } from 'react'
import {
  BookOpen,
  Books,
  CircleDashed,
  FilmSlate,
  GameController,
  Headphones,
  Microphone,
  VinylRecord,
  Star,
  Television,
  YoutubeLogo,
} from '@phosphor-icons/react'

const ICON: Record<string, typeof Star> = {
  movie: FilmSlate,
  tv: Television,
  anime: Television,
  manga: BookOpen,
  novel: BookOpen,
  comic: BookOpen,
  book: Books,
  audiobook: Headphones,
  channel: YoutubeLogo,
  video: YoutubeLogo,
  podcast: Microphone,
  game: GameController,
  music: VinylRecord,
}
export function Cover({ src, kind, size = '' }: { src?: string | null; kind: string; size?: string }) {
  const [bad, setBad] = useState(false),
    I = ICON[kind] ?? CircleDashed
  useEffect(() => setBad(false), [src])
  return (
    <div className={`cover ${size}`}>
      <I size={size ? 20 : 32} aria-hidden />
      {src && !bad && <img src={src} alt="" loading="lazy" onError={() => setBad(true)} />}
    </div>
  )
}
