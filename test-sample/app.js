// Sample JavaScript Application
const app = {
    init() {
        console.log('Application started');
        this.bindEvents();
        this.updateStatus('Ready');
    },
    
    bindEvents() {
        document.getElementById('submitBtn').addEventListener('click', () => {
            alert('Form submitted successfully!');
        });
        
        document.getElementById('cancelBtn').addEventListener('click', () => {
            alert('Operation cancelled');
        });
        
        document.getElementById('deleteBtn').addEventListener('click', () => {
            if (confirm('Are you sure?')) {
                alert('Item deleted');
            }
        });
    },
    
    updateStatus(status) {
        document.getElementById('status').textContent = status;
    },
    
    messages: {
        welcome: 'Welcome',
        goodbye: 'Goodbye',
        error: 'Error occurred',
        success: 'Operation successful',
        loading: 'Loading...',
        save: 'Save',
        cancel: 'Cancel',
        delete: 'Delete',
        edit: 'Edit',
        search: 'Search',
        filter: 'Filter',
        export: 'Export',
        import: 'Import'
    }
};

document.addEventListener('DOMContentLoaded', () => {
    app.init();
});
