export const useCategoriesStore = defineStore('categories', () => {
    const categories = shallowRef([]);

    async function getAllCategories () {
        const data = await fetch(`/read/category`)
        .then(response => response.json())
        .then(data => data)
        .catch(error => {
            console.error(`Fetch error: ${error}`);
            return [];
        });

        // Normalise en tableau : chaque catégorie expose id, name, keywords
        // (utilisé par le matching par mots-clés du PRD05).
        categories.value = Array.isArray(data) ? data : (data ? [data] : []);
    }

    async function updateCategory (category) {
        // edit category
        const response = await fetch(`/update/category`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(category)
        });

        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }

        console.log('Category updated in database');
    }

    return {
        categories,
        getAllCategories,
        updateCategory
    }
});