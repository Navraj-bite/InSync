from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import os
from typing import List, Optional
import json
from dotenv import load_dotenv
from groq import Groq

# Load environment variables from .env file
load_dotenv()

app = FastAPI(title="InSync API")

# Configure CORS for Chrome extension
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Chrome extension origin
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Initialize Groq client
client = Groq(api_key=os.getenv("GROQ_API_KEY"))


class Tab(BaseModel):
    title: str
    url: str


class CategorizeRequest(BaseModel):
    tabs: List[Tab]
    custom_categories: Optional[List[str]] = None


class CategoryResult(BaseModel):
    category: str
    tabs: List[Tab]


class UncertainTab(BaseModel):
    tab: Tab
    suggested_categories: List[str]


class CategorizeResponse(BaseModel):
    categories: List[CategoryResult]
    uncertain_tabs: Optional[List[UncertainTab]] = None


@app.get("/")
async def root():
    return {"message": "InSync API", "status": "running"}


@app.post("/categorize", response_model=CategorizeResponse)
async def categorize_tabs(request: CategorizeRequest):
    """
    Categorize browser tabs using Groq AI.

    Accepts a list of tabs and returns them organized into logical categories.
    Optionally accepts custom categories from the user.
    Also returns tabs that AI is uncertain about for user to decide.
    """
    if not request.tabs:
        return CategorizeResponse(categories=[], uncertain_tabs=[])

    # Check for API key
    if not os.getenv("GROQ_API_KEY"):
        raise HTTPException(
            status_code=500,
            detail="GROQ_API_KEY environment variable not set"
        )

    try:
        # Prepare tab data
        tabs_data = [{"title": tab.title, "url": tab.url} for tab in request.tabs]

        # Create prompt based on mode (auto or manual)
        if request.custom_categories:
            # Manual mode - user provided categories
            categories_list = ", ".join(request.custom_categories)
            prompt = f"""Analyze the following browser tabs and organize them into the user-specified categories.

Tabs:
{json.dumps(tabs_data, indent=2)}

USER-SPECIFIED CATEGORIES: {categories_list}

IMPORTANT RULES:
- You MUST use ONLY the categories provided by the user: {categories_list}
- Sort each tab into one of these categories
- If a tab doesn't fit well into any category (ambiguous), add it to the "uncertain" list
- Do NOT create new categories - only use the ones provided

Return your response as a JSON object with this exact structure:
{{
  "categories": [
    {{
      "category": "Category Name",
      "tabs": [
        {{"title": "tab title", "url": "tab url"}}
      ]
    }}
  ],
  "uncertain": [
    {{
      "tab": {{"title": "tab title", "url": "tab url"}},
      "suggested_categories": ["Category1", "Category2"]
    }}
  ]
}}

- Return ONLY the JSON object, no additional text or markdown
- Only include categories that have at least one tab
- For uncertain tabs, suggest the 2-3 most likely categories from the user's list
- If a tab could reasonably fit in multiple categories, mark it as uncertain"""
        else:
            # Auto mode - AI decides categories
            prompt = f"""Analyze the following browser tabs and organize them into logical categories.

Tabs:
{json.dumps(tabs_data, indent=2)}

IMPORTANT: Group ALL similar tabs into the SAME category. For example:
- ALL news websites (CNN, BBC, NYTimes, etc.) should be in ONE "News" category
- ALL social media tabs should be in ONE "Social Media" category
- ALL shopping sites should be in ONE "Shopping" category
- ALL coding/development tabs should be in ONE "Development" category

Return your response as a JSON object with this exact structure:
{{
  "categories": [
    {{
      "category": "Category Name",
      "tabs": [
        {{"title": "tab title", "url": "tab url"}}
      ]
    }}
  ],
  "uncertain": [
    {{
      "tab": {{"title": "tab title", "url": "tab url"}},
      "suggested_categories": ["Category1", "Category2"]
    }}
  ]
}}

Rules:
- MERGE similar tabs into broad categories (News, Social Media, Shopping, Entertainment, Work, Development, etc.)
- Do NOT create separate categories for each website - group them together by PURPOSE
- Use clear, concise category names (1-2 words max)
- Create only 3-6 categories total, keeping them broad
- If a tab could fit in multiple categories, add it to "uncertain" with 2-3 suggested categories
- Return ONLY the JSON object, no additional text or markdown"""

        # Call Groq API
        response = client.chat.completions.create(
            model="llama-3.1-8b-instant",
            messages=[{"role": "user", "content": prompt}],
            temperature=0.3,
            max_tokens=4096
        )

        # Extract response text
        response_text = response.choices[0].message.content

        # Parse JSON response
        # Try to extract JSON if it's wrapped in markdown code blocks
        if "```json" in response_text:
            json_start = response_text.find("```json") + 7
            json_end = response_text.find("```", json_start)
            response_text = response_text[json_start:json_end].strip()
        elif "```" in response_text:
            json_start = response_text.find("```") + 3
            json_end = response_text.find("```", json_start)
            response_text = response_text[json_start:json_end].strip()

        result = json.loads(response_text)

        # Validate and convert to response model
        categories = []
        for cat in result.get("categories", []):
            category_result = CategoryResult(
                category=cat["category"],
                tabs=[Tab(**tab) for tab in cat["tabs"]]
            )
            categories.append(category_result)

        # Handle uncertain tabs
        uncertain_tabs = []
        for uncertain in result.get("uncertain", []):
            uncertain_tab = UncertainTab(
                tab=Tab(**uncertain["tab"]),
                suggested_categories=uncertain["suggested_categories"]
            )
            uncertain_tabs.append(uncertain_tab)

        return CategorizeResponse(categories=categories, uncertain_tabs=uncertain_tabs)

    except json.JSONDecodeError as e:
        raise HTTPException(
            status_code=500,
            detail=f"Failed to parse AI response: {str(e)}"
        )
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Categorization failed: {str(e)}"
        )


@app.get("/health")
async def health_check():
    """Health check endpoint"""
    api_key_set = bool(os.getenv("GROQ_API_KEY"))
    return {
        "status": "healthy",
        "api_key_configured": api_key_set
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
