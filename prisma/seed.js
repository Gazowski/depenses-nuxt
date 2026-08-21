const { PrismaClient } = require('@prisma/client')
const prisma = new PrismaClient()

async function main() {
  const income = await prisma.category.upsert({
    where: { id: 'income' },
    update: {},
    create: {
      id: 'income',
      name: 'Revenus',
      keywords: 'cas mfq-af,cas mfq-sfs,msp federal govt,pay canada,pay paie/payroll,ctc canada,ins psdcp/rsdfp',
      groupe: 'Revenu',
      color: '#0AFF99',
    },
  })

  const investment = await prisma.category.upsert({
    where: { id: 'investment' },
    update: {},
    create: {
      id: 'investment',
      name: 'Investissement',
      keywords: 'inv agora,msp ind all epargne,4004839474,msp fstq actionnair',
      groupe: 'Interne',
      color: '#A1FF0A',
    },
  })

  const groceries = await prisma.category.upsert({
    where: { id: 'groceries' },
    update: {},
    create: {
      id: 'groceries',
      name: 'Épicerie',
      keywords: 'maxi,kim phat,pc express,flashfood,iga,du pain,metro,walmart,costco,super c,provigo,groupe mayrand,poissonnerie,bulk barn,premiere moisson,fruiterie la legumiere,b and g,odessa beloeil,epicerie le mista,origines p.c.,t&t supermarket #040',
      groupe: 'Dépense',
      color: '#FFD300',
    },
  })

  const reccurent = await prisma.category.upsert({
    where: { id: 'reccurent' },
    update: {},
    create: {
      id: 'reccurent',
      name: 'Récurrent',
      keywords: 'hp *instant,frais bancaires,ins ind all ass mtl,securplus,fizz,amazon web service,netflix.com,ins industrielle,lns spl,bpy hydro-quebec,paiement sainte-julie ville de - taxes,sainte-julie, ville de - taxes,css des patriotes-services de garde,cpsj,cpc / scp 275433,frais annuels,ins uv assurance,ins traders mtl.,ssq,paiement css des patriotes,ins admin by cl,ins pshcp/rssfp',
      groupe: 'Dépense',
      color: '#0AEFFF',
    },
  })

  const home = await prisma.category.upsert({
    where: { id: 'home' },
    update: {},
    create: {
      id: 'home',
      name: 'Maison',
      keywords: 'amazon.ca,mondou,ardenne,saaq-permis,amzn, aubainerie,dollarama,bureau en gros,canac,canadian tire,cdn tire,rona,home depot,ikea,penningtons,aubainerie,ardene,appliance parts,serres dauphinais,alipaycanad,tigre geant,saaq-immatriculation,atlas tools,groupe archambault,sp vegetomix,pepiniere jardin 2000,oldnavy.com,via rail canada inc,sc passport montreal,amazon,urban planet,paypal *riversol,terminus longueuil,*sheindistri,yellow,pneus chartrand mecani,paypal *reitmans,shapermint,urbanplanet,shell,affirm canada,boulangerie ange,mobil dépôt,studio la pomme verte,klarna* logitech,teangle inc,virement interac-envoyer des fonds,glbe victorias,savoncanton,entretiens quatre sais,gap outlet ca,paypal *crocscanada,paypal *rubinoshoes,tpv achat aliments algato 88825501,tpv achat joshua perets a1346388,tpv achat rfbt-cf promen 15886502,paypal *marcelle,quincaillerie saint-ju,tpv achat institut l\'esse 79605188,virement interac-recevoir des fonds',
      groupe: 'Dépense',
      color: '#FF8700',
    },
  })

  const health = await prisma.category.upsert({
    where: { id: 'health' },
    update: {},
    create: {
      id: 'health',
      name: 'Santé',
      keywords: 'tonik bar beaute,centre dentaire,pharmaprix,jean coutu,brunet,uniprix,kinatex sports physio,paypal *vichy,boutique biron sommeil,clinique sante dix30,clinique podiatrique s,visibilite 360,greiche & scaff,bath & body works (can,apnee sante,doyle - longueuil,oral science inc.,institut lessen,omylaborato,epiderma,bathbodywor,clinique psb,paypal *sleepeh,nutrisimple',
      groupe: 'Dépense',
      color: '#BE0AFF',
    },
  })

  const leisure = await prisma.category.upsert({
    where: { id: 'leisure' },
    update: {},
    create: {
      id: 'leisure',
      name: 'Sport et Loisirs',
      keywords: 'tuango,decathlon,mcdonald,retrait a un gab,mlle cafe,jouets et cie,sepaq,pizza,www.jaimontour,restaurant,restau,chez vincent,presotea,second-cup,societe du vieux-port,zwift,cinema,kuto,complexe julie-quilles,castle dracula,sq *camerise du richel,a&w,babbel babbel,anouslascience.fr,station des bieres et,cremerie aux petits de,le poke station,tim hortons,muffin plus,crave,kimpo,sq *ici velo,bijouterie lavigueur s,paypal *ebay us,iron body fit ste-juli,primeau velo brossard,cycles et sports rober,notre-boeuf de grace l,sixflagspar,nbx*gymnases ste-julie,tpv préaut. complété wilson gas stop 158 bk158dei,econofitness,lepokestation,zibo,poke bowl,subway,primevideo,la cantine grecque,ls kinton ramen,les delices lafrenaie,la belle et la boeuf,clef de l\'enigme,www.no900.com,no. 900,bistro des bieres belg,benny bbq longueuil,iru izakaya,the keg st. bruno,chez cheval sainte jul,am dejeuner brossard',
      groupe: 'Dépense',
      color: '#147DF5',
    },
  })

  const unknown = await prisma.category.upsert({
    where: { id: 'unknown' },
    update: {},
    create: {
      id: 'unknown',
      name: 'Inconnu',
      keywords: '',
      groupe: 'Dépense',
      color: '#D9D9D9',
    },
  })

  const blacklist = await prisma.category.upsert({
    where: { id: 'blacklist' },
    update: {},
    create: {
      id: 'blacklist',
      name: 'Ignore',
      keywords: 'paiement pc financial mastercard,paiement mbc',
      groupe: 'Interne',
      color: '#FFFFFF',
    },
  })

  const loan = await prisma.category.upsert({
    where: { id: 'loan' },
    update: {},
    create: {
      id: 'loan',
      name: 'Pret Hypothécaire',
      keywords: 'int sous-cpte taux fixe 2,capital payé au sous-cpte 2,intérêts,capital payé au sous-cpte',
      groupe: 'Dépense',
      color: '#580AFF',
    },
  })
}

main()
  .then(async () => {
    await prisma.$disconnect()
  })
  .catch(async (e) => {
    console.error(e)
    await prisma.$disconnect()
    process.exit(1)
  })