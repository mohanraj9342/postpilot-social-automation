import os
from openai import OpenAI

client = OpenAI(api_key=os.getenv("OPENAI_API_KEY"))

def generate_content(topic):
    prompt = f"""
    Generate:
    1. Instagram caption with hashtags
    2. LinkedIn post (professional)
    Topic: {topic}
    """

    response = client.chat.completions.create(
        model="gpt-4o-mini",
        messages=[{"role": "user", "content": prompt}]
    )

    return response.choices[0].message.content