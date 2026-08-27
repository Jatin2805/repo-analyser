const express = require("express")
const cors = require("cors")
const Groq = require("groq-sdk");
const axios = require("axios");
require("dotenv").config()
const app = express();
app.use(cors())
app.use(express.json())
const groq = new Groq({
    apiKey: process.env.GROQ_API_KEY
});
app.get("/api/test",(req,res)=>{
    res.json({
        message:"Backend is working"

    })

})
app.post("/api/groq-test", async (req, res) => {
    try {
        const response = await groq.chat.completions.create({
            messages: [
                {
                    role: "user",
                    content: "Explain what a GitHub repository is in one sentence."
                }
            ],
            model: "llama-3.3-70b-versatile"
        });

        res.json({
            message: response.choices[0].message.content
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            error: "Groq API request failed"
        });
    }
});
app.post("/api/github", async (req, res) => {
    try {
        const { repoUrl } = req.body;

        if (!repoUrl) {
            return res.status(400).json({
                error: "GitHub repository URL is required"
            });
        }

        const parts = repoUrl.split("github.com/")[1].split("/");

        const owner = parts[0];
        const repo = parts[1];

        const response = await axios.get(
            `https://api.github.com/repos/${owner}/${repo}`
        );

        res.json({
            name: response.data.name,
            description: response.data.description,
            language: response.data.language,
            stars: response.data.stargazers_count,
            forks: response.data.forks_count
        });

    } catch (error) {
        console.error(error.response?.data || error.message);

        res.status(500).json({
            error: "Unable to fetch GitHub repository"
        });
    }
});
app.post("/api/repo-files", async (req, res) => {
    try {
        const { repoUrl } = req.body;

        if (!repoUrl) {
            return res.status(400).json({
                error: "GitHub repository URL is required"
            });
        }

        console.log("Repository URL:", repoUrl);

        const parts = repoUrl.split("github.com/")[1].split("/");

        const owner = parts[0];
        const repo = parts[1];

        console.log("Owner:", owner);
        console.log("Repo:", repo);

        // First get repository information
        const repoResponse = await axios.get(
            `https://api.github.com/repos/${owner}/${repo}`,
            {
                timeout: 10000
            }
        );

        const branch = repoResponse.data.default_branch;

        console.log("Default branch:", branch);

        // Now get the repository tree
        const treeResponse = await axios.get(
            `https://api.github.com/repos/${owner}/${repo}/git/trees/${branch}`,
            {
                params: {
                    recursive: 1
                },
                timeout: 10000
            }
        );

        console.log("Files received:", treeResponse.data.tree.length);

        const files = treeResponse.data.tree
            .filter(item => item.type === "blob")
            .map(item => item.path)
            // .filter(file => {
            //     const ignored = [
            //         "node_modules/",
            //         ".git/",
            //         "dist/",
            //         "build/",
            //         "coverage/"
            //     ];

            //     const extensions = [
            //         ".js",
            //         ".jsx",
            //         ".ts",
            //         ".tsx",
            //         ".py",
            //         ".java",
            //         ".cpp",
            //         ".c",
            //         ".html",
            //         ".css",
            //         ".json",
            //         ".md"
            //     ];

            //     const shouldIgnore = ignored.some(folder =>
            //         file.startsWith(folder)
            //     );

            //     const hasValidExtension = extensions.some(ext =>
            //         file.endsWith(ext)
            //     );

            //     return !shouldIgnore && hasValidExtension;
            // });

        res.json({
            owner,
            repo,
            branch,
            fileCount: files.length,
            files
        });

    } catch (error) {
        console.error("GitHub error:", error.response?.data || error.message);

        res.status(500).json({
            error: "Unable to fetch repository files",
            details: error.message
        });
    }
});

app.post("/api/file-content", async (req, res) => {
    try {
        const { repoUrl, filePath } = req.body;

        if (!repoUrl || !filePath) {
            return res.status(400).json({
                error: "Repository URL and file path are required"
            });
        }

        const parts = repoUrl.split("github.com/")[1].split("/");

        const owner = parts[0];
        const repo = parts[1];

        const response = await axios.get(
            `https://api.github.com/repos/${owner}/${repo}/contents/${filePath}`,
            {
                timeout: 10000
            }
        );

        const content = Buffer.from(
            response.data.content,
            "base64"
        ).toString("utf-8");

        res.json({
            file: filePath,
            content
        });

    } catch (error) {
        console.error(
            "File error:",
            error.response?.data || error.message
        );

        res.status(500).json({
            error: "Unable to fetch file content"
        });
    }
});

app.post("/api/analyze", async (req, res) => {
    try {
        const { repoUrl } = req.body;

        if (!repoUrl) {
            return res.status(400).json({
                error: "GitHub repository URL is required"
            });
        }

        // -----------------------------
        // 1. Extract owner and repo
        // -----------------------------

        const parts = repoUrl
            .split("github.com/")[1]
            .split("/");

        const owner = parts[0];
        const repo = parts[1];

        console.log(`Analyzing ${owner}/${repo}`);

        // -----------------------------
        // 2. Get repository information
        // -----------------------------

        const repoResponse = await axios.get(
            `https://api.github.com/repos/${owner}/${repo}`,
            {
                timeout: 10000
            }
        );

        const repository = repoResponse.data;

        // -----------------------------
        // 3. Get file tree
        // -----------------------------

        const treeResponse = await axios.get(
            `https://api.github.com/repos/${owner}/${repo}/git/trees/${repository.default_branch}`,
            {
                params: {
                    recursive: 1
                },
                timeout: 10000
            }
        );

        // -----------------------------
        // 4. Get useful files
        // -----------------------------

        const files = treeResponse.data.tree
            .filter(item => item.type === "blob")
            .map(item => item.path)
            .filter(file => {
                const ignoredFolders = [
                    "node_modules/",
                    ".git/",
                    "dist/",
                    "build/",
                    "coverage/",
                    "venv/",
                    "__pycache__/"
                ];

                const ignoredFiles = [
                    "package-lock.json",
                    "yarn.lock",
                    "pnpm-lock.yaml"
                ];

                const extensions = [
                    ".js",
                    ".jsx",
                    ".ts",
                    ".tsx",
                    ".py",
                    ".java",
                    ".cpp",
                    ".c",
                    ".html",
                    ".css",
                    ".json",
                    ".md",
                    ".txt",
                    ".yml",
                    ".yaml"
                ];

                const ignoredFolder = ignoredFolders.some(folder =>
                    file.startsWith(folder)
                );

                const ignoredFile = ignoredFiles.includes(file);

                const validExtension = extensions.some(extension =>
                    file.endsWith(extension)
                );

                return !ignoredFolder &&
                       !ignoredFile &&
                       validExtension;
            })
            .slice(0, 15);

        console.log("Files selected:", files);

        // -----------------------------
        // 5. Fetch file contents
        // -----------------------------

        const fileContents = [];

        for (const file of files) {
            try {
                const response = await axios.get(
                    `https://api.github.com/repos/${owner}/${repo}/contents/${file}`,
                    {
                        timeout: 10000
                    }
                );

                if (response.data.encoding === "base64") {
                    const content = Buffer.from(
                        response.data.content,
                        "base64"
                    ).toString("utf-8");

                    fileContents.push({
                        file,
                        content: content.slice(0, 5000)
                    });
                }

            } catch (error) {
                console.log(`Could not read ${file}`);
            }
        }

        // -----------------------------
        // 6. Create project context
        // -----------------------------

        let projectContext = "";

        for (const file of fileContents) {
            projectContext += `
FILE: ${file.file}

${file.content}

--------------------------------
`;
        }

        // -----------------------------
        // 7. Send project to Groq
        // -----------------------------

        const prompt = `
You are a software project analyzer.

Analyze the GitHub repository information and source files below.

Give a concise but useful summary containing:

1. Project name
2. What the project does
3. Technologies used
4. Main features
5. How the project works
6. Important project structure
7. Overall purpose

Do not invent information that is not present in the repository.

Repository:
Name: ${repository.name}
Description: ${repository.description || "No description"}
Main language: ${repository.language || "Not specified"}

Repository files:

${projectContext}
`;

        const groqResponse = await groq.chat.completions.create({
            messages: [
                {
                    role: "user",
                    content: prompt
                }
            ],
            model: "llama-3.3-70b-versatile"
        });

        const summary =
            groqResponse.choices[0].message.content;

        // -----------------------------
        // 8. Return result
        // -----------------------------

        res.json({
            repository: repository.name,
            summary
        });

    } catch (error) {

        console.error(
            "Analysis error:",
            error.response?.data || error.message
        );

        res.status(500).json({
            error: "Unable to analyze repository",
            details: error.message
        });
    }
});
const PORT = 5000;
app.listen(PORT,()=>{
    console.log(`server running on port ${PORT}`)
})