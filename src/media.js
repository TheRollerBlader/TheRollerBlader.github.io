// Everything that is waiting on a file. Put files in public/media and set src to '/media/<file>'.
// Items without a src show a labelled placeholder. .mp4 and .webm play as video, anything else shows as an image.
// A YouTube link works as src too. poster is the picture shown before a video plays.
// full makes a picture open a bigger file in a new tab.
export const MEDIA = [
  { title: 'SignBridge', kind: 'Demo video', src: 'https://youtu.be/CuQjH74ii2M', poster: '/media/signbridge.jpg' },
  { title: 'FRC Vision Scout', kind: 'Launch video', src: '/media/frc-vision-scout.mp4', poster: '/media/frc-vision-scout.jpg' },
  { title: 'Rocky', kind: 'Explainer video', src: '/media/rocky.mp4', poster: '/media/rocky.jpg' },
  { title: 'Synthetic Sentinels', kind: 'Science fair board', src: '/media/synthetic-sentinels.jpg', full: '/media/synthetic-sentinels-poster.webp' },
  { title: 'Flood Alert', kind: 'Explainer video', src: 'https://youtu.be/vbJGqyJKncw', poster: '/media/flood-drone.jpg' },
]
const news = (title, kind, file) => ({ title, kind, src: `/media/news/${file}.mp4`, poster: `/media/news/${file}.jpg` })
export const NEWS = [
  news('Fire truck pull', 'Prosper raises money for special needs programs', 'fire-truck-pull'),
  news('Drill team and sports medicine', 'Three students who do both', 'sports-medicine'),
  news('Lady Talons', 'Rock Hill’s all-girls robotics team', 'girls-robotics'),
  news('Directing Chicago', 'The theater’s first student assistant director', 'chicago-tech'),
  news('McKinney Roots', 'Baseball players volunteer at a nonprofit farm', 'mckinney-roots'),
]
