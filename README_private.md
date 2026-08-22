this is a web app to overview personal finance.
 ## TODO
- avec le skill PRD, créer un skill PRD-04-assignation-transaction.md. 
mission: lors de chaque import de transaction via un fichier csv, associe chaque transaction a une catégorie.
* pour associer une catégorie est associé a une transaction quand un de ses keywords est contenu dans la description de la transaction.
* si aucun mot clé ne figure dans la description, la transaction est catégoriser dans 'unknow'
* pour chaque transaction, la catégorie reste éditable (feature déjà en place, ne pas la briser)

- [ ] pour la catégorisation des inconnus. 
  - [ ] récuperer toutes les transactions inconnus
  - [ ] boucler sur ces transactions , récuperer leur description
  - [ ] a l'aide de l'IA et de la base de donnée de catégorie faire une proposition de catégorisation
  - [ ] valider la catégorisation par une intervention humaine ou proposer une correction par l'humain (select des catérogie existante)
  - [ ] une fois la catégorie choisie, lister toutes les autres transactions qui ont la meme description, les afficher dans une liste avec chacun une case a cocher (coché par défaut) et inviter l'utilisateur a associé les transactions coché par l'utilisateur
  - [ ] associer les transactions a la catégorie
  - [ ] passer a la prochaine transaction 'inconnue' (prochain tour de la boucle)
- [ ] ajouter un bouton pour catégoriser les transactions inconnues
- [ ] créer une page pour gérer la catégorisation des transactions inconnues

  - a déterminer
    - [ ] choix de LLM pour traiter la catégorisation
    - [ ] faire la prompt

---

## Features
- [ ] upload csv file
- [ ] sort transactions by category and year and month
- [ ] show transactions by category and year and month
- [ ] show transactions by category and year and month in a pie chart
- [ ] show evolution of budget

## stack
- nuxt 3
- local sql database (with wampserver)
- prisma
- primevue

## overview
user can upload a csv file with transactions. the app will parse the file and store the transactions in a local sql database. the user can then sort the transactions by category and year and month. the user can also see the transactions by category and year and month in a pie chart. the user can also see the evolution of the budget in a line chart.

## categories
- income
- investment
- groceries
- recurrent
- health
- home
- leisure
- mortgage
- unknown
- ignore