function simulate(data, svg) {
    const width = parseInt(svg.attr("viewBox").split(' ')[2]);
    const height = parseInt(svg.attr("viewBox").split(' ')[3]);
    const main_group = svg.append("g").attr("transform", "translate(0, 0)");

    const countryCounts = {};
    data.nodes.forEach(node => {
        if (node.country) {
            countryCounts[node.country] = (countryCounts[node.country] || 0) + 1;
        }
    });

    const topCountries = Object.entries(countryCounts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(d => d[0]);

    const colorScale = d3.scaleOrdinal()
        .domain(topCountries)
        .range(d3.schemeCategory10);

    const legendContent = d3.select("#legend-content");
    topCountries.forEach(country => {
        const item = legendContent.append("div").attr("class", "legend-item");
        item.append("span")
            .attr("class", "legend-color")
            .style("background-color", colorScale(country));
        item.append("span").text(country);
    });

    const node_degree = {};
    data.nodes.forEach(node => {
        node_degree[node.id] = node.degree || 0;
    });

    const degreeExtent = d3.extent(Object.values(node_degree));
    const scale_radius = d3.scaleSqrt()
        .domain(degreeExtent)
        .range([3, 12]);

    const scale_link_stroke_width = d3.scaleLinear()
        .domain(d3.extent(data.links, d => d.weight || 1))
        .range([1, 3]);

    const link_elements = main_group.append("g")
        .attr('transform', 'translate(' + (width / 2) + ',' + (height / 2) + ')')
        .attr("class", "links")
        .selectAll(".line")
        .data(data.links)
        .enter()
        .append("line")
        .style("stroke-width", d => scale_link_stroke_width(d.weight || 1));

    const node_elements = main_group.append("g")
        .attr('transform', 'translate(' + (width / 2) + ',' + (height / 2) + ')')
        .attr("class", "nodes")
        .selectAll(".node")
        .data(data.nodes)
        .enter()
        .append('g')
        .attr("class", d => 'node country-' + (d.country ? d.country.replace(/\s+/g, '-') : 'unknown'))
        .on("mouseenter", function(event, d) {
            node_elements.style("opacity", node =>
                node.country === d.country ? 1 : 0.2
            );
            link_elements.style("opacity", 0.2);
        })
        .on("mouseleave", function() {
            node_elements.style("opacity", 1);
            link_elements.style("opacity", 0.6);
        })
        .on("click", function(event, d) {
            showTooltip(event, d);
        })
        .call(d3.drag()
            .on("start", dragstarted)
            .on("drag", dragged)
            .on("end", dragended));

    node_elements.append("circle")
        .attr("r", d => scale_radius(node_degree[d.id] || 1))
        .attr("fill", d => {
            if (d.country && topCountries.includes(d.country)) {
                return colorScale(d.country);
            }
            return "#A9A9A9";
        })
        .attr("stroke", "#fff")
        .attr("stroke-width", 1.5);

    node_elements.append("text")
        .attr("class", "label")
        .attr("text-anchor", "middle")
        .attr("dy", d => scale_radius(node_degree[d.id] || 1) + 10)
        .text(d => d.id)
        .style("font-size", "8px")
        .style("pointer-events", "none");

    const tooltip = d3.select("#tooltip");

    function showTooltip(event, d) {
        const papers = d.papers ? d.papers.join("<br>") : "No papers listed";
        const affiliation = d.affiliation || "No affiliation data";

        tooltip.html(
                '<strong>Author:</strong> ' + d.id + '<br>' +
                '<strong>Country:</strong> ' + (d.country || "Unknown") + '<br>' +
                '<strong>Degree:</strong> ' + (node_degree[d.id] || 0) + '<br>' +
                '<strong>Papers:</strong><br>' + papers + '<br>' +
                '<strong>Affiliation:</strong><br>' + affiliation
            )
            .style("left", (event.pageX + 10) + "px")
            .style("top", (event.pageY - 10) + "px")
            .style("opacity", 1);
    }

    d3.select("body").on("click", function(event) {
        if (!event.target.closest(".node")) {
            tooltip.style("opacity", 0);
        }
    });

    let chargeStrength = -30;
    let collideRadiusFactor = 4;
    let linkStrength = 0.1;

    const ForceSimulation = d3.forceSimulation(data.nodes)
        .force("collide", d3.forceCollide().radius(d => scale_radius(node_degree[d.id] || 1) * collideRadiusFactor))
        .force("x", d3.forceX())
        .force("y", d3.forceY())
        .force("charge", d3.forceManyBody().strength(chargeStrength))
        .force("link", d3.forceLink(data.links)
            .id(d => d.id)
            .distance(50)
            .strength(linkStrength)
        )
        .on("tick", ticked);

    function ticked() {
        node_elements.attr('transform', d => 'translate(' + d.x + ',' + d.y + ')');
        link_elements
            .attr("x1", d => d.source.x)
            .attr("x2", d => d.target.x)
            .attr("y1", d => d.source.y)
            .attr("y2", d => d.target.y);
    }

    function dragstarted(event, d) {
        if (!event.active) ForceSimulation.alphaTarget(0.3).restart();
        d.fx = d.x;
        d.fy = d.y;
    }

    function dragged(event, d) {
        d.fx = event.x;
        d.fy = event.y;
    }

    function dragended(event, d) {
        if (!event.active) ForceSimulation.alphaTarget(0);
        d.fx = null;
        d.fy = null;
    }

    svg.call(d3.zoom()
        .extent([
            [0, 0],
            [width, height]
        ])
        .scaleExtent([0.5, 8])
        .on("zoom", zoomed));

    function zoomed(event) {
        main_group.attr("transform", event.transform);
    }

    d3.select("#charge-slider").on("input", function() {
        chargeStrength = +this.value;
        d3.select("#charge-value").text(chargeStrength);
        ForceSimulation.force("charge", d3.forceManyBody().strength(chargeStrength));
        ForceSimulation.alpha(0.3).restart();
    });

    d3.select("#collide-slider").on("input", function() {
        collideRadiusFactor = +this.value;
        d3.select("#collide-value").text(collideRadiusFactor);
        ForceSimulation.force("collide", d3.forceCollide().radius(d => scale_radius(node_degree[d.id] || 1) * collideRadiusFactor));
        ForceSimulation.alpha(0.3).restart();
    });

    d3.select("#link-slider").on("input", function() {
        linkStrength = +this.value;
        d3.select("#link-value").text(linkStrength.toFixed(2));
        ForceSimulation.force("link", d3.forceLink(data.links)
            .id(d => d.id)
            .distance(50)
            .strength(linkStrength)
        );
        ForceSimulation.alpha(0.3).restart();
    });
}