// Dates are the planned additions to the BUBLIKI catalogue.
export const upcomingMovies = [
  {
    slug: 'minecraft',
    title: 'A Minecraft Movie',
    date: '2027-07-06',
    year: 2025,
    ageRating: '6+',
    trailerId: 'wJO_vIDZn-I',
    genres: 'Adventure / Fantasy',
    synopsis: {
      en: 'Four unlikely companions are pulled into a world made of blocks. With help from Steve, they learn to build and craft their way past its dangers and find a way home.',
      et: 'Neli kaaslast satuvad klotsidest maailma. Steve’i abiga õpivad nad ehitama ja meisterdama, et ohtudest jagu saada ja koju jõuda.',
      ru: 'Четверо героев попадают в мир из блоков. Вместе со Стивом они учатся строить и мастерить, чтобы справиться с опасностями и вернуться домой.',
    },
  },
  {
    slug: 'american-psycho',
    title: 'American Psycho',
    date: '2027-09-06',
    year: 2000,
    ageRating: '18+',
    trailerId: '81mibtQWWBg',
    genres: 'Horror / Thriller',
    synopsis: {
      en: 'Patrick Bateman is a Wall Street banker obsessed with status and appearances. As his violent impulses intensify, the divide between his polished public life and his private fantasies begins to blur.',
      et: 'Wall Streeti pankur Patrick Bateman on kinnisideeks võtnud staatuse ja välimuse. Tema vägivaldsete tungide süvenedes hakkab avaliku elu ja salajaste fantaasiate piir kaduma.',
      ru: 'Банкир с Уолл-стрит Патрик Бейтман одержим статусом и внешним блеском. Его жестокие порывы усиливаются, и грань между безупречной публичной жизнью и тайными фантазиями стирается.',
    },
  },
  {
    slug: 'morbius',
    title: 'Morbius',
    date: '2027-12-06',
    year: 2022,
    ageRating: '12+',
    trailerId: 'oZ6iiRrz1SY',
    genres: 'Action / Fantasy / Horror',
    synopsis: {
      en: 'Biochemist Michael Morbius tries to cure a rare blood disorder. His experiment gives him extraordinary abilities and a thirst for blood he struggles to control.',
      et: 'Biokeemik Michael Morbius otsib ravi haruldasele verehaigusele. Katse annab talle erakordsed võimed ja verejanu, mida on raske ohjeldada.',
      ru: 'Биохимик Майкл Морбиус пытается вылечить редкое заболевание крови. Эксперимент наделяет его необычайными способностями и жаждой крови, которую всё труднее сдерживать.',
    },
  },
  {
    slug: 'evangelion-1',
    title: 'Evangelion: 1.0 You Are (Not) Alone',
    date: '2028-01-01',
    year: 2007,
    ageRating: '12+',
    trailerId: 'hVLAd-uvwpo',
    genres: 'Anime / Animation / Science fiction',
    synopsis: {
      en: 'Shinji Ikari is summoned to Tokyo-3 to pilot Evangelion Unit-01. Alongside fellow pilot Rei Ayanami, he must defend the city from creatures known as Angels.',
      et: 'Shinji Ikari kutsutakse Tokyo-3 linna Evangelioni üksust 01 juhtima. Koos piloot Rei Ayanamiga peab ta kaitsma linna ingliteks kutsutud olendite eest.',
      ru: 'Синдзи Икари вызывают в Токио-3, чтобы он стал пилотом «Евангелиона-01». Вместе с Рэй Аянами ему предстоит защитить город от существ, известных как Ангелы.',
    },
  },
  {
    slug: 'evangelion-2',
    title: 'Evangelion: 2.0 You Can (Not) Advance',
    date: '2028-01-01',
    year: 2009,
    ageRating: '15+',
    trailerId: 'MpHYJ19wGgQ',
    genres: 'Anime / Animation / Science fiction',
    synopsis: {
      en: 'New pilots Asuka and Mari enter the fight as the Angels grow more dangerous. Shinji struggles to find his place among the pilots while NERV pushes ahead with plans of its own.',
      et: 'Kui inglid muutuvad üha ohtlikumaks, liituvad võitlusega uued piloodid Asuka ja Mari. Shinji otsib pilootide seas oma kohta, samal ajal kui NERV viib ellu oma plaane.',
      ru: 'Когда Ангелы становятся опаснее, в бой вступают новые пилоты Аска и Мари. Синдзи пытается найти своё место среди пилотов, пока организация NERV ведёт собственную игру.',
    },
  },
  {
    slug: 'evangelion-3',
    title: 'Evangelion: 3.0 You Can (Not) Redo',
    date: '2028-01-01',
    year: 2012,
    ageRating: '15+',
    trailerId: 'pwLw2hNNz2M',
    genres: 'Anime / Animation / Science fiction',
    synopsis: {
      en: 'Shinji wakes up fourteen years later in a world he barely recognizes. A young pilot named Kaworu offers him answers and a chance to change what happened.',
      et: 'Shinji ärkab neliteist aastat hiljem maailmas, mida ta vaevu ära tunneb. Noor piloot Kaworu pakub talle vastuseid ja võimalust juhtunut muuta.',
      ru: 'Синдзи просыпается четырнадцать лет спустя в мире, который едва узнаёт. Молодой пилот Каору предлагает ему ответы и шанс изменить случившееся.',
    },
  },
]

export function upcomingArtwork(slug: string) {
  return `/images/upcoming/${slug}.webp`
}
