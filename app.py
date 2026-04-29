from flask import Flask, render_template, request
from services.ai_generator import generate_content

app = Flask(__name__)

@app.route("/", methods=["GET", "POST"])
def index():
    result = None

    if request.method == "POST":
        topic = request.form["topic"]
        result = generate_content(topic)

    return render_template("index.html", result=result)

if __name__ == "__main__":
    app.run(debug=True)