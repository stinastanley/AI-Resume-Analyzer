document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('uploadForm');
    const fileInput = document.getElementById('resumeFile');
    const fileNameDisplay = document.getElementById('fileNameDisplay');
    const analyzeButton = document.getElementById('analyzeButton');
    const resultsDiv = document.getElementById('results');
    const messageBox = document.getElementById('message-box');
    const coverageScore = document.getElementById('coverageScore');
    const aiSummary = document.getElementById('aiSummary');
    const missingKeywordsList = document.getElementById('missingKeywordsList');
    
    // Backend URL (must match the port and endpoint in server.js)
    const BACKEND_URL = 'http://localhost:3000/analyze-resume';

    // Helper to show messages
    function showMessage(text, type = 'loading') {
        messageBox.textContent = text;
        messageBox.className = ''; // Clear existing classes
        messageBox.classList.add(type);
        messageBox.style.display = 'block';
    }

    function hideMessage() {
        messageBox.style.display = 'none';
    }

    // --- Event Listeners ---

    // File change listener
    fileInput.addEventListener('change', () => {
        if (fileInput.files.length > 0) {
            const file = fileInput.files[0];
            if (file.type === 'application/pdf') {
                fileNameDisplay.textContent = `File selected: ${file.name}`;
                analyzeButton.disabled = false;
                hideMessage();
                resultsDiv.style.display = 'none';
            } else {
                fileNameDisplay.textContent = 'Invalid file type. Please select a PDF.';
                analyzeButton.disabled = true;
                showMessage('Please upload a PDF file.', 'error');
            }
        } else {
            fileNameDisplay.textContent = 'Click here to upload your PDF resume';
            analyzeButton.disabled = true;
            hideMessage();
        }
    });

    // Form submission handler
    form.addEventListener('submit', async (e) => {
        e.preventDefault();

        const file = fileInput.files[0];
        if (!file) {
            showMessage('Please select a resume file first.', 'error');
            return;
        }

        // Disable UI and show loading
        analyzeButton.disabled = true;
        analyzeButton.textContent = 'Analyzing... Please wait (up to 30 seconds)';
        resultsDiv.style.display = 'none';
        showMessage('Uploading and analyzing file...', 'loading');

        const formData = new FormData();
        formData.append('resume', file);

        try {
            const response = await fetch(BACKEND_URL, {
                method: 'POST',
                body: formData
            });

            const data = await response.json();

            if (response.ok && data.success) {
                const analysis = data.analysis;
                
                // Display success message and data
                showMessage('Analysis Complete!', 'success');
                
                // Update Results UI
                coverageScore.textContent = `${analysis.skillCoveragePercentage}%`;
                aiSummary.textContent = analysis.summary;
                
                // Update Missing Keywords
                missingKeywordsList.innerHTML = '';
                if (analysis.missingKeywords && analysis.missingKeywords.length > 0) {
                    analysis.missingKeywords.forEach(keyword => {
                        const li = document.createElement('li');
                        li.textContent = keyword;
                        missingKeywordsList.appendChild(li);
                    });
                } else {
                    missingKeywordsList.innerHTML = '<li>No significant missing keywords detected based on the analysis.</li>';
                }

                resultsDiv.style.display = 'block';

            } else {
                // Handle server-side errors
                const errorMsg = data.error || 'Unknown error during analysis.';
                showMessage(`Analysis failed: ${errorMsg}`, 'error');
                resultsDiv.style.display = 'none';
            }

        } catch (error) {
            console.error('Fetch error:', error);
            showMessage('Network error: Could not connect to the backend server (Check if server.js is running).', 'error');
        } finally {
            analyzeButton.disabled = false;
            analyzeButton.textContent = 'Analyze Resume';
        }
    });
});
